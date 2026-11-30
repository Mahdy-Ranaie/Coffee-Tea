import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { generateAuthFixtures } from "../../scripts/generate-auth-fixtures.cjs";
import { normalizeAuthenticationMobile } from "@/application/validation/authentication";
import { AccountStatus } from "@/domain/entities/account";
import { loadSyntheticCredentialHashes } from "@/infrastructure/authentication/synthetic-credentials";
import { readAccountDirectory } from "@/infrastructure/persistence/repositories/json/account-repositories";
import { getCredentialAuthentication } from "@/server/composition/session-authentication";
import { handleAuthenticationRequest, readBoundedJson } from "@/server/authentication/http";
import { authenticationCookies, challengeCookie } from "@/server/authentication/cookies";

type InventoryAccount = { id: number; mobile: string; password?: string; status: AccountStatus };
type Inventory = { generation: string; accounts: InventoryAccount[] };
const loginFailure = { ok: false, code: "INVALID_CREDENTIALS" };
const localOrigin = "http://127.0.0.1:3101";

/** Builds a same-origin request with the normal loopback host and an optional browser binding. */
function authRequest(action: string, data?: object, cookie = "", origin = localOrigin) {
  return new NextRequest(localOrigin + "/api/v1/auth/" + action, {
    method: "POST",
    headers: {
      Host: "127.0.0.1:3101",
      Origin: origin,
      Cookie: cookie,
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
  });
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
describe("synthetic credential fixtures", () => {
  let root: string;
  let fixtureRoot: string;
  let localRoot: string;
  let inventory: Inventory;

  async function readInventory(profile = ""): Promise<Inventory> {
    return JSON.parse(
      await readFile(join(localRoot, profile, "manual-login-accounts.json"), "utf8"),
    );
  }

  /** Points the existing composition at the disposable fixture and runtime directories. */
  function usePrivateRuntime() {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_AUTH_ENABLED", "true");
    vi.stubEnv("DEV_CREDENTIAL_AUTH_ENABLED", "true");
    vi.stubEnv("DEV_AUTH_FIXTURE_PROFILE", "manual");
    vi.stubEnv("PRODUCT_FLOW_ORDER_DATA_DIR", join(root, "orders"));
    vi.stubEnv("DEV_AUTH_MAILBOX", "isolated-test");
    vi.spyOn(process, "cwd").mockReturnValue(root);
  }

  beforeAll(async () => {
    const seed = join(process.cwd(), "data", "mock");
    root = await mkdtemp(join(tmpdir(), "product-flow-auth-fixtures-"));
    fixtureRoot = join(root, "data", "mock");
    localRoot = join(root, "data", "local");
    await cp(seed, fixtureRoot, { recursive: true });
    await generateAuthFixtures(root);
    inventory = await readInventory();
  }, 20_000);

  afterAll(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    if (root) await rm(root, { recursive: true, force: true });
  });

  it("validates the required account scenarios, original identifiers and current classification references", async () => {
    const { accounts, availableRoles } = await readAccountDirectory(fixtureRoot);
    expect(accounts).toHaveLength(17);
    expect(
      accounts.slice(0, 6).map(({ id, customerId, roleIds }) => [id, customerId, roleIds]),
    ).toEqual([
      [1, undefined, [201, 202]],
      [2, undefined, [202]],
      [3, undefined, [202]],
      [4, 1, [203]],
      [5, 2, [203]],
      [6, undefined, [204]],
    ]);
    expect(accounts.filter(({ isSuperAdmin }) => isSuperAdmin)).toHaveLength(2);
    expect(accounts.filter(({ isActive }) => isActive)).toHaveLength(13);
    const active = accounts.filter(
      ({ isActive, isSuperAdmin, roleIds }) => isActive && !isSuperAdmin && roleIds.length === 1,
    );
    for (const [roleId, total] of [
      [201, 2],
      [202, 3],
      [203, 3],
      [204, 2],
    ]) {
      expect(active.filter(({ roleIds }) => roleIds.includes(roleId))).toHaveLength(total);
    }
    expect(accounts.filter(({ status }) => status === AccountStatus.INACTIVE)).toHaveLength(2);
    expect(
      accounts.filter(({ status }) => status === AccountStatus.PENDING_ACTIVATION),
    ).toHaveLength(2);
    expect(
      accounts.filter(({ roleIds, isSuperAdmin }) => !isSuperAdmin && roleIds.length > 1),
    ).toHaveLength(1);
    expect(new Set(accounts.map(({ mobile }) => mobile)).size).toBe(accounts.length);
    for (const account of accounts) {
      expect(normalizeAuthenticationMobile(account.mobile)).toBe(account.mobile);
      for (const id of account.roleIds)
        expect(availableRoles.find((role) => role.id === id)).toMatchObject({
          accountTypeId: account.accountTypeId,
          isActive: true,
        });
    }
    const file = join(fixtureRoot, "users.json");
    const original = await readFile(file, "utf8");
    const rows = JSON.parse(original);
    try {
      for (const invalid of [
        { ...rows[0], id: rows[1].id },
        { ...rows[0], mobile: rows[1].mobile },
        { ...rows[0], mobile: "09000000000" },
        { ...rows[0], roleIds: [203] },
        { ...rows[0], status: "PENDING_ACTIVATION" },
      ]) {
        await writeFile(file, JSON.stringify([invalid, ...rows.slice(1)]));
        await expect(readAccountDirectory(fixtureRoot)).rejects.toThrow();
      }
    } finally {
      await writeFile(file, original);
    }
  });

  it("loads the generated hashes once and authenticates every eligible fixture through the normal workflow", async () => {
    const { accounts } = await readAccountDirectory(fixtureRoot);
    const hashes = await loadSyntheticCredentialHashes(localRoot, undefined, accounts);
    expect(hashes.size).toBe(15);
    expect(new Set(hashes.values()).size).toBe(hashes.size);
    expect([...hashes.values()].every((hash) => hash.startsWith("$argon2id$"))).toBe(true);
    usePrivateRuntime();
    try {
      const runtime = await getCredentialAuthentication("localhost");
      if (!runtime) throw new Error("Synthetic credential runtime unavailable.");
      for (const account of inventory.accounts) {
        const result = await runtime.credentials.loginWithPassword({
          mobile: account.mobile,
          password: account.password ?? "unconfigured-password",
        });
        if (account.status === AccountStatus.ACTIVE) {
          if (!result.ok) throw new Error("Eligible fixture could not sign in: " + account.id);
          expect(result.user.id).toBe(account.id);
          await expect(runtime.sessions.resolve(result.accessToken)).resolves.toMatchObject({
            user: { id: account.id },
          });
        } else {
          expect(result).toEqual(loginFailure);
        }
      }
      const { mobile } = inventory.accounts[0];
      expect(
        await runtime.credentials.loginWithPassword({ mobile, password: "wrong-password" }),
      ).toEqual(loginFailure);
      const admin = await runtime.credentials.loginWithPassword({
        mobile,
        password: inventory.accounts[0].password!,
      });
      if (!admin.ok) throw new Error("Expected an authenticated Super Admin.");
      const owner = () => runtime.sessions.resolve(admin.accessToken);
      const pending = accounts.find(({ status }) => status === AccountStatus.PENDING_ACTIVATION);
      if (!pending) throw new Error("Expected a pending fixture.");
      await runtime.provisioningAdmin.execute(owner, "account.deactivate", { id: pending.id });
      await expect(
        runtime.provisioningAdmin.execute(owner, "account.reactivate", { id: pending.id }),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      const inactive = accounts.find(({ status }) => status === AccountStatus.INACTIVE);
      if (!inactive) throw new Error("Expected an inactive fixture.");
      await expect(
        runtime.provisioningAdmin.execute(owner, "account.reactivate", { id: inactive.id }),
      ).resolves.toMatchObject({ id: inactive.id });
      expect(await getCredentialAuthentication("localhost")).toBe(runtime);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  }, 25_000);

  it("verifies credential HTTP boundaries, refresh replay, logout and isolated OTP delivery", async () => {
    usePrivateRuntime();
    try {
      const { mobile, password } = inventory.accounts[1];
      const login = { mobile, password };
      const foreign = authRequest("password", login, "", "https://foreign.invalid");
      expect((await handleAuthenticationRequest(foreign, "password")).status).toBe(403);
      expect(
        (await handleAuthenticationRequest(authRequest("password", { mobile }), "password")).status,
      ).toBe(400);
      expect(
        (
          await handleAuthenticationRequest(
            authRequest("password", { mobile, password: "incorrect-password" }),
            "password",
          )
        ).status,
      ).toBe(401);
      const response = await handleAuthenticationRequest(
        authRequest("password", login),
        "password",
      );
      expect(await response.json()).toEqual({
        ok: true,
        data: { destination: "/staff/dashboard" },
      });
      expect(response.headers.get("cache-control")).toBe("no-store");
      const refresh = response.cookies.get(authenticationCookies.refresh);
      if (!refresh) throw new Error("Missing browser refresh binding.");
      expect(refresh).toMatchObject({ httpOnly: true, sameSite: "strict", path: "/" });
      const prior = "pf-refresh=" + refresh.value;
      const rotated = await handleAuthenticationRequest(
        authRequest("refresh", undefined, prior),
        "refresh",
      );
      const successor = rotated.cookies.get(authenticationCookies.refresh);
      if (!successor) throw new Error("Missing refresh rotation successor.");
      expect(successor.value === refresh.value).toBe(false);
      expect(
        (await handleAuthenticationRequest(authRequest("refresh", undefined, prior), "refresh"))
          .status,
      ).toBe(401);
      expect(
        (
          await handleAuthenticationRequest(
            authRequest("refresh", undefined, "pf-refresh=" + successor.value),
            "refresh",
          )
        ).status,
      ).toBe(401);

      const challenge = await handleAuthenticationRequest(
        authRequest("otp-request", { mobile }),
        "otp-request",
      );
      expect(challenge.status).toBe(200);
      const binding = challenge.cookies.get(challengeCookie("login"));
      if (!binding) throw new Error("Missing OTP browser binding.");
      const message = JSON.parse(
        await readFile(
          join(root, "data", "runtime", "auth-otp", "isolated-test", binding.value + ".json"),
          "utf8",
        ),
      );
      const otp = await handleAuthenticationRequest(
        authRequest("otp", { mobile, otp: message.code }, binding.name + "=" + binding.value),
        "otp",
      );
      expect(otp.status).toBe(200);
      const access = otp.cookies.get(authenticationCookies.access);
      if (!access) throw new Error("Missing OTP session.");
      expect(
        (
          await handleAuthenticationRequest(
            authRequest("logout", undefined, access.name + "=" + access.value),
            "logout",
          )
        ).status,
      ).toBe(200);
      const runtime = await getCredentialAuthentication("localhost");
      expect(await runtime?.sessions.resolve(access.value)).toBeNull();
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  }, 20_000);

  it("rejects malformed, mislabeled and oversized credential bodies", async () => {
    function request(body: string, type = "application/json") {
      return new Request(localOrigin, { method: "POST", headers: { "Content-Type": type }, body });
    }
    await expect(readBoundedJson(request('{"value":'), 1024)).resolves.toBeUndefined();
    await expect(readBoundedJson(request('{"value":true}', "text/plain"))).resolves.toBeUndefined();
    await expect(readBoundedJson(request('{"value":true}'), 6)).resolves.toBeUndefined();
    await expect(
      readBoundedJson(request('{"value":true}', "application/json; charset=utf-8")),
    ).resolves.toEqual({ value: true });
  });

  it("activates the pending customer fixture once under concurrent proof submission", async () => {
    usePrivateRuntime();
    try {
      const { accounts } = await readAccountDirectory(fixtureRoot);
      const pending = accounts.find(
        ({ status, customerId }) =>
          status === AccountStatus.PENDING_ACTIVATION && customerId !== undefined,
      );
      if (!pending) throw new Error("Missing pending customer scenario.");
      const runtime = await getCredentialAuthentication("localhost");
      if (!runtime) throw new Error("Synthetic credential runtime unavailable.");
      const source = "synthetic-activation";
      const request = await runtime.verification.request(
        "activation",
        { mobile: pending.mobile },
        source,
      );
      if (!request.ok) throw new Error("Missing activation challenge.");
      const message = JSON.parse(
        await readFile(
          join(root, "data", "runtime", "auth-otp", "isolated-test", request.id + ".json"),
          "utf8",
        ),
      );
      const context = { source, challengeId: request.id };
      const proof = await runtime.verification.verify(
        "activation",
        { mobile: pending.mobile, otp: message.code },
        context,
      );
      if (!proof.ok) throw new Error("Missing verified activation grant.");
      const password = "first-password-for-synthetic-activation";
      const credentials = { mobile: pending.mobile, password, confirmation: password };
      const binding = { token: proof.token, challengeId: request.id };
      const attempts = await Promise.allSettled([
        runtime.provisioning.complete("activation", credentials, binding),
        runtime.provisioning.complete("activation", credentials, binding),
      ]);
      expect(attempts.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(
        await runtime.credentials.loginWithPassword({ mobile: pending.mobile, password }),
      ).toMatchObject({
        ok: true,
        user: { id: pending.id, customerId: pending.customerId, roles: ["Customer"] },
      });
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  });

  it("keeps routine initialization idempotent and resets only the selected profile", async () => {
    expect(await generateAuthFixtures(root)).toBe(17);
    expect((await readInventory()).generation).toBe(inventory.generation);
    await generateAuthFixtures(root, "playwright");
    const beforeReset = await readInventory("playwright");
    await generateAuthFixtures(root, "playwright", true);
    const afterReset = await readInventory("playwright");
    expect(afterReset.generation).not.toBe(beforeReset.generation);
    expect(afterReset.accounts[0].password === beforeReset.accounts[0].password).toBe(false);
    expect((await readInventory()).generation).toBe(inventory.generation);
    const { accounts } = await readAccountDirectory(fixtureRoot);
    await expect(loadSyntheticCredentialHashes(localRoot, "../mock", accounts)).rejects.toThrow();
    const file = join(localRoot, "playwright", "synthetic-password-hashes.json");
    const generated = JSON.parse(await readFile(file, "utf8"));
    await writeFile(
      file,
      JSON.stringify({ ...generated, credentials: generated.credentials.slice(1) }),
    );
    await expect(loadSyntheticCredentialHashes(localRoot, "playwright", accounts)).rejects.toThrow(
      "Incomplete",
    );
    await expect(generateAuthFixtures(root, "playwright")).rejects.toThrow("--reset");
  }, 20_000);
});
