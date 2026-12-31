import { randomBytes } from "node:crypto";
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";
import { NextResponse } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { IOtpDelivery } from "@/application/interfaces/authentication-security";
import type { IJwtTokenService } from "@/application/interfaces/jwt-token-service";
import type {
  IAuthenticationRepository,
  IAuthenticationTransaction,
} from "@/application/interfaces/session-repository";
import { AuthenticationChallenges } from "@/application/services/authentication-challenges";
import { AuthenticationCredentials } from "@/application/services/authentication-credentials";
import { AuthenticationSessions } from "@/application/services/authentication-sessions";
import { resetPasswordSchema } from "@/application/validation/authentication";
import { AccountType } from "@/domain/entities/account";
import { createAuthenticationSecrets } from "@/infrastructure/authentication/authentication-secrets";
import { loadJoseJwtTokenService } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { MemoryAuthenticationRepository } from "@/infrastructure/authentication/memory-authentication-repository";
import { authenticationPolicy as policy } from "@/server/config/authentication";
import {
  clearAuthenticationCookies,
  writeAuthenticationCookie,
} from "@/server/authentication/cookies";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const mobile = "+989120000007";
const password = "synthetic-password-beyond-minimum";
const otherPassword = "different-synthetic-password";
const source = "test-loopback";
const secrets = createAuthenticationSecrets(randomBytes(32));
let jwt: IJwtTokenService;
let dummy: string;
let passwordHash: string;

beforeAll(async () => {
  const keys = await generateKeyPair("RS256", { extractable: true });
  jwt = await loadJoseJwtTokenService({
    issuer: "product-flow-test",
    audience: "authentication-test",
    activeKeyId: "ephemeral",
    ttlSeconds: policy.accessSeconds,
    privateKey: await exportPKCS8(keys.privateKey),
    publicKey: await exportSPKI(keys.publicKey),
    previousPublicKeys: {},
  });
  [dummy, passwordHash] = await Promise.all([
    secrets.hashPassword(secrets.opaqueToken()),
    secrets.hashPassword(password),
  ]);
});

/** Assembles the normal services over an isolated store, controllable clock and synthetic delivery. */
async function fixture(failPasswordAudit = false) {
  let at = Date.now();
  let account: AuthenticatedIdentity["user"] | undefined = {
    id: 11,
    name: "Synthetic account",
    mobile,
    accountType: AccountType.CUSTOMER,
    customerId: 7,
    roles: ["Customer"],
    isSuperAdmin: false,
    isActive: true,
  };
  const accounts = {
    byMobile: async (number: string) => (account?.mobile === number ? account : undefined),
    byId: async (id: number) => (account?.id === id ? account : undefined),
  };
  const repository = new MemoryAuthenticationRepository(policy.auditLimit);
  await repository.execute(at, (tx) => tx.setPasswordHash(11, passwordHash));
  const sent = new Map<string, string>();
  const delivery: IOtpDelivery = {
    async send({ id, code }) {
      sent.set(id, code);
    },
  };
  const clock = () => at;
  const sessions = new AuthenticationSessions(repository, accounts, secrets, jwt, policy, clock);
  const challenges = new AuthenticationChallenges(
    repository,
    accounts,
    secrets,
    delivery,
    policy,
    clock,
  );
  const credentialsRepository: IAuthenticationRepository = failPasswordAudit
    ? {
        readSession: repository.readSession.bind(repository),
        execute<T>(at: number, work: (tx: IAuthenticationTransaction) => Promise<T> | T) {
          return repository.execute(at, (tx) =>
            work({
              ...tx,
              audit(event) {
                if (event.kind === "password.change" && event.result === "success")
                  throw new Error("Injected audit failure");
                return tx.audit(event);
              },
            }),
          );
        },
      }
    : repository;
  const credentials = new AuthenticationCredentials(
    credentialsRepository,
    accounts,
    secrets,
    challenges,
    sessions,
    policy,
    dummy,
    clock,
  );
  return {
    repository,
    sessions,
    challenges,
    credentials,
    sent,
    clock,
    login: (value = password) =>
      credentials.loginWithPassword({ mobile, password: value }, { source }),
    advance: (ms: number) => {
      at += ms;
    },
    issueOtherSession: () =>
      repository.execute(at, (tx) =>
        sessions.issue(tx, {
          id: 12,
          name: "Other synthetic account",
          mobile: "+989120000008",
          accountType: AccountType.CUSTOMER,
          customerId: 8,
          roles: ["Customer"],
          isSuperAdmin: false,
          isActive: true,
        }),
      ),
    deactivate: () => {
      account = undefined;
    },
    async issue(purpose: "login" | "recovery") {
      const result = await challenges.request(mobile, purpose, source);
      if (!result.ok) throw new Error("OTP request failed.");
      const otp = sent.get(result.id);
      if (!otp) throw new Error("OTP delivery failed.");
      return { input: { mobile, otp }, context: { source, challengeId: result.id } };
    },
  };
}

describe("UC-006 local credential and session services", () => {
  it("changes only the authenticated account, revokes all its sessions and retires recovery atomically", async () => {
    const f = await fixture();
    const first = await f.login();
    const second = await f.login();
    const unrelated = await f.issueOtherSession();
    if (!first.ok || !second.ok) throw new Error("Expected eligible sessions");
    const challenge = await f.issue("recovery");
    const grant = await f.credentials.verifyRecovery(challenge.input, challenge.context);
    if (!grant.ok) throw new Error("Expected a recovery grant");
    const input = {
      currentPassword: password,
      newPassword: otherPassword,
      confirmPassword: otherPassword,
    };
    await expect(
      f.credentials.changeOwnPassword(undefined, input, { source }),
    ).resolves.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(
      f.credentials.changeOwnPassword(first.accessToken, { ...input, accountId: 12 }, { source }),
    ).resolves.toMatchObject({ code: "INVALID_INPUT" });
    const results = await Promise.all([
      f.credentials.changeOwnPassword(first.accessToken, input, { source }),
      f.credentials.changeOwnPassword(second.accessToken, input, { source }),
    ]);
    expect(results).toEqual([{ ok: true }, { ok: false, code: "UNAUTHENTICATED" }]);
    await expect(f.sessions.resolve(first.accessToken)).resolves.toBeNull();
    await expect(f.sessions.rotate(second.refreshToken)).resolves.toMatchObject({ ok: false });
    await expect(f.repository.readSession(unrelated.sessionId)).resolves.toMatchObject({
      revoked: false,
    });
    await expect(f.credentials.resetPassword(grant.token, { password })).resolves.toMatchObject({
      ok: false,
    });
    await expect(f.login()).resolves.toMatchObject({ ok: false });
    await expect(f.login(otherPassword)).resolves.toMatchObject({ ok: true });
    expect(f.repository.auditEvents().filter(({ kind }) => kind === "password.change")).toEqual([
      expect.objectContaining({ result: "success", accountId: 11 }),
    ]);
  });

  it("rate-limits incorrect current passwords without changing the credential or revoking the session", async () => {
    const f = await fixture();
    const session = await f.login();
    if (!session.ok) throw new Error("Expected a session");
    const input = {
      currentPassword: "wrong",
      newPassword: otherPassword,
      confirmPassword: otherPassword,
    };
    for (let attempt = 0; attempt < policy.passwordAttempts; attempt++) {
      await expect(
        f.credentials.changeOwnPassword(session.accessToken, input, { source }),
      ).resolves.toMatchObject({ code: "INVALID_CREDENTIALS" });
    }
    await expect(
      f.credentials.changeOwnPassword(
        session.accessToken,
        { ...input, currentPassword: password },
        { source },
      ),
    ).resolves.toMatchObject({ code: "RATE_LIMITED" });
    await expect(f.sessions.resolve(session.accessToken)).resolves.toMatchObject({
      user: { id: 11 },
    });
    await expect(f.repository.execute(f.clock(), (tx) => tx.passwordHash(11))).resolves.toBe(
      passwordHash,
    );
    expect(f.repository.auditEvents().at(-1)).toMatchObject({
      kind: "password.change",
      result: "limited",
    });
  });

  it("rolls back the password, session revocation and related audit when the final audit write fails", async () => {
    const f = await fixture(true);
    const session = await f.login();
    if (!session.ok) throw new Error("Expected a session");
    await expect(
      f.credentials.changeOwnPassword(
        session.accessToken,
        {
          currentPassword: password,
          newPassword: otherPassword,
          confirmPassword: otherPassword,
        },
        { source },
      ),
    ).rejects.toThrow("Injected audit failure");
    await expect(f.sessions.resolve(session.accessToken)).resolves.toMatchObject({
      user: { id: 11 },
    });
    await expect(f.repository.execute(f.clock(), (tx) => tx.passwordHash(11))).resolves.toBe(
      passwordHash,
    );
    expect(f.repository.auditEvents().map(({ kind }) => kind)).toEqual(["password.login"]);
  });
  it("applies host-only Secure HttpOnly cookie attributes and expires the same scoped cookie", () => {
    const response = new NextResponse();
    writeAuthenticationCookie(response, "pf-access", "synthetic-cookie", Date.now() + 1000, true);
    expect(response.headers.get("set-cookie")).toMatch(
      /pf-access=synthetic-cookie.*Path=\/.*Secure.*HttpOnly.*SameSite=strict/i,
    );
    expect(response.headers.get("set-cookie")?.toLowerCase()).not.toContain("domain=");
    clearAuthenticationCookies(response, true, ["pf-access"]);
    expect(response.headers.get("set-cookie")).toMatch(/pf-access=;.*1970/i);
  });

  it("rolls back credential changes and audit if a transaction fails before publishing", async () => {
    const f = await fixture();
    await expect(
      f.repository.execute(f.clock(), async (tx) => {
        await tx.setPasswordHash(11, dummy);
        await tx.audit({ kind: "password.reset", result: "success", at: f.clock(), accountId: 11 });
        throw new Error("Unpublished transaction.");
      }),
    ).rejects.toThrow("Unpublished transaction");
    expect(await f.repository.execute(f.clock(), (tx) => tx.passwordHash(11))).toBe(passwordHash);
    expect(f.repository.auditEvents()).toEqual([]);
  });

  it("uses salted Argon2id, preserves long passwords and validates new password length", async () => {
    const secondHash = await secrets.hashPassword(password);
    expect(secondHash).toMatch(/^\$argon2id\$/);
    expect(secondHash).not.toBe(passwordHash);
    expect(await secrets.verifyPassword(secondHash, password)).toBe(true);
    expect(await secrets.verifyPassword(secondHash, password + "extra")).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: "a".repeat(11) }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: "a".repeat(12) }).success).toBe(true);
    expect(resetPasswordSchema.safeParse({ password: "🙂".repeat(6) }).success).toBe(false);
  });

  it("normalizes mobile numbers, uses current account state and emits generic login failures", async () => {
    const f = await fixture();
    const result = await f.credentials.loginWithPassword(
      { mobile: "۰۹۱۲۰۰۰۰۰۰۷", password },
      { source },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await f.sessions.resolve(result.accessToken)).toMatchObject({
      source: "session",
      user: { id: 11, customerId: 7 },
    });
    const invalid = await f.login("wrong password");
    expect(
      await f.credentials.loginWithPassword({ mobile: "+989120000009", password }, { source }),
    ).toEqual(invalid);
    f.deactivate();
    expect(await f.login()).toEqual(invalid);
    expect(await f.sessions.resolve(result.accessToken)).toBeNull();
    expect(f.repository.auditEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "password.login", result: "success", accountId: 11 }),
        expect.objectContaining({ kind: "password.login", result: "failed" }),
      ]),
    );
  });

  it("throttles the fifth password failure without extending the lock on further requests", async () => {
    const f = await fixture();
    for (let attempt = 1; attempt < policy.passwordAttempts; attempt++) {
      expect(await f.login("wrong password")).toEqual({ ok: false, code: "INVALID_CREDENTIALS" });
    }
    expect(await f.login("wrong password")).toEqual({ ok: false, code: "RATE_LIMITED" });
    f.advance(policy.throttleMs - 1000);
    expect(await f.login()).toEqual({ ok: false, code: "RATE_LIMITED" });
    f.advance(1000);
    expect((await f.login()).ok).toBe(true);
  });

  it("applies a request-source budget across distinct account identifiers", async () => {
    const f = await fixture();
    for (let i = 0; i < policy.sourceOtpRequests; i++) {
      const result = await f.challenges.request(
        "+1202555" + String(i).padStart(4, "0"),
        "login",
        source,
      );
      expect(result.ok).toBe(true);
    }
    expect(await f.challenges.request(mobile, "login", source)).toEqual({
      ok: false,
      code: "RATE_LIMITED",
    });
    expect(f.sent.size).toBe(0);
  });

  it("enforces OTP purpose, resend interval, supersession, expiry and attempt limit", async () => {
    const f = await fixture();
    const initial = await f.issue("login");
    expect(initial.input.otp).toMatch(/^\d{6}$/);
    const stored = await f.repository.execute(f.clock(), (tx) => tx.challenge(mobile, "login"));
    expect(stored?.digest).toMatch(/^[a-f0-9]{64}$/);
    expect(stored?.digest).not.toBe(initial.input.otp);
    expect(await f.challenges.request(mobile, "login", source)).toEqual({
      ok: false,
      code: "RATE_LIMITED",
    });
    f.advance(policy.resendMs);
    const latest = await f.issue("login");
    expect((await f.credentials.loginWithOtp(initial.input, initial.context)).ok).toBe(false);
    const recovery = await f.issue("recovery");
    expect((await f.credentials.loginWithOtp(recovery.input, recovery.context)).ok).toBe(false);
    const wrong = latest.input.otp === "000000" ? "000001" : "000000";
    for (let attempt = 0; attempt < policy.otpAttempts; attempt++) {
      expect((await f.credentials.loginWithOtp({ mobile, otp: wrong }, latest.context)).ok).toBe(
        false,
      );
    }
    expect((await f.credentials.loginWithOtp(latest.input, latest.context)).ok).toBe(false);
    f.advance(policy.otpMs);
    expect((await f.credentials.verifyRecovery(recovery.input, recovery.context)).ok).toBe(false);
  });

  it("atomically consumes OTP login codes even when concurrent callers verify them", async () => {
    const f = await fixture();
    const { input, context } = await f.issue("login");
    const results = await Promise.all([
      f.credentials.loginWithOtp(input, context),
      f.credentials.loginWithOtp(input, context),
    ]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect((await f.credentials.loginWithOtp(input, context)).ok).toBe(false);
  });

  it("rotates opaque tokens, detects replay and keeps independent sessions active", async () => {
    const f = await fixture();
    const first = await f.login();
    const second = await f.login();
    if (!first.ok || !second.ok) throw new Error("Session creation failed.");
    const claims = await jwt.verifyAccessToken(first.accessToken);
    expect(claims.exp - claims.iat).toBe(900);
    expect(first.sessionExpiresAt - f.clock()).toBe(86_400_000);
    expect(
      await f.repository.execute(f.clock(), (tx) => tx.refresh(first.refreshToken)),
    ).toBeUndefined();
    const [one, concurrent] = await Promise.all([
      f.sessions.rotate(first.refreshToken),
      f.sessions.rotate(first.refreshToken),
    ]);
    if (!one.ok) throw new Error("Rotation failed.");
    expect(concurrent.ok).toBe(false);
    expect(one.refreshToken).not.toBe(first.refreshToken);
    expect(one.sessionExpiresAt).toBe(first.sessionExpiresAt);
    expect(await f.sessions.resolve(one.accessToken)).toBeNull();
    expect((await f.sessions.rotate(one.refreshToken)).ok).toBe(false);
    expect(await f.sessions.resolve(second.accessToken)).toMatchObject({ user: { id: 11 } });
    const audit = JSON.stringify(f.repository.auditEvents());
    expect(audit).toContain("session.replay");
    expect(audit).not.toContain(first.refreshToken);
    expect(audit).not.toContain(password);
  });

  it("enforces absolute expiry and revokes a browser session before logout returns", async () => {
    const f = await fixture();
    const first = await f.login();
    const second = await f.login();
    if (!first.ok || !second.ok) throw new Error("Session creation failed.");
    await f.sessions.revoke(first.accessToken, first.refreshToken);
    expect(await f.sessions.resolve(first.accessToken)).toBeNull();
    expect((await f.sessions.rotate(first.refreshToken)).ok).toBe(false);
    f.advance(policy.sessionMs - 1000);
    const renewed = await f.sessions.rotate(second.refreshToken);
    if (!renewed.ok) throw new Error("Rotation failed.");
    expect(renewed.sessionExpiresAt).toBe(second.sessionExpiresAt);
    f.advance(1000);
    expect((await f.sessions.rotate(renewed.refreshToken)).ok).toBe(false);
  });

  it("consumes a verified recovery grant once and revokes all account sessions", async () => {
    const f = await fixture();
    const sessions = await Promise.all([f.login(), f.login()]);
    const { input, context } = await f.issue("recovery");
    const recovery = await f.credentials.verifyRecovery(input, context);
    if (!recovery.ok) throw new Error("Recovery verification failed.");
    expect((await f.credentials.verifyRecovery(input, context)).ok).toBe(false);
    expect((await f.credentials.resetPassword(recovery.token, { password: "short" })).ok).toBe(
      false,
    );
    const resets = await Promise.all([
      f.credentials.resetPassword(recovery.token, { password: otherPassword }),
      f.credentials.resetPassword(recovery.token, { password: otherPassword }),
    ]);
    expect(resets.filter(({ ok }) => ok)).toHaveLength(1);
    for (const session of sessions) {
      if (!session.ok) throw new Error("Session creation failed.");
      expect(await f.sessions.resolve(session.accessToken)).toBeNull();
      expect((await f.sessions.rotate(session.refreshToken)).ok).toBe(false);
    }
    expect((await f.login()).ok).toBe(false);
    expect((await f.login(otherPassword)).ok).toBe(true);
  });

  it("rejects a recovery grant after the original challenge has expired", async () => {
    const f = await fixture();
    const { input, context } = await f.issue("recovery");
    const recovery = await f.credentials.verifyRecovery(input, context);
    if (!recovery.ok) throw new Error("Recovery verification failed.");
    f.advance(policy.otpMs);
    expect(
      (await f.credentials.resetPassword(recovery.token, { password: otherPassword })).ok,
    ).toBe(false);
    expect((await f.login()).ok).toBe(true);
  });
});
