import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";
import { describe, expect, it } from "vitest";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { ProvisioningPurpose } from "@/application/interfaces/account-provisioning-repository";
import type {
  IOtpDelivery,
  IAuthenticationAccounts,
} from "@/application/interfaces/authentication-security";
import {
  AccountProvisioning,
  type ProvisioningProof,
} from "@/application/services/account-provisioning";
import { AuthenticationChallenges } from "@/application/services/authentication-challenges";
import { AuthenticationCredentials } from "@/application/services/authentication-credentials";
import { AuthenticationSessions } from "@/application/services/authentication-sessions";
import { AuthorizationAdministration } from "@/application/services/authorization-administration";
import { AuthorizationDirectory } from "@/application/services/authorization-directory";
import { AuthorizationService } from "@/application/services/authorization-service";
import { ProvisioningAdministration } from "@/application/services/provisioning-administration";
import { ProvisioningQueries } from "@/application/services/provisioning-queries";
import { ProvisioningVerification } from "@/application/services/provisioning-verification";
import { normalizeAuthenticationMobile } from "@/application/validation/authentication";
import type { ProvisioningAdminAction } from "@/application/validation/provisioning";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { createAuthenticationSecrets } from "@/infrastructure/authentication/authentication-secrets";
import { loadJoseJwtTokenService } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { createAuthorizationSeed } from "@/infrastructure/persistence/repositories/in-memory/authorization-seed";
import { MemoryAuthorizationRepository } from "@/infrastructure/persistence/repositories/in-memory/authorization-repository";
import { provisioningGrid } from "@/infrastructure/persistence/repositories/in-memory/provisioning-grid";
import {
  JsonAccountTypeRepository,
  readAccountDirectory,
} from "@/infrastructure/persistence/repositories/json/account-repositories";
import { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";
import { authenticationPolicy } from "@/server/config/authentication";
import { provisioningPolicy } from "@/server/config/provisioning";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const root = join(process.cwd(), "data", "mock");
const start = Date.now();
const password = "fixture-only password 2026";
const customerMobile = "+989100000001";
const staffMobile = "+989100000002";
const source = "test-loopback";
const passwordInput = (mobile: string) => ({ mobile, password, confirmation: password });
const registeredInput = (mobile: string) => ({
  ...passwordInput(mobile),
  name: "Synthetic Customer",
});

/** Composes the production application services over isolated synthetic state and real local cryptography. */
async function fixture() {
  const types = new JsonAccountTypeRepository(root);
  const directory = new AuthorizationDirectory(types);
  const fixtures = await readAccountDirectory(root);
  const customers = (await new JsonOrderStore("unused", root).readSeedCustomers()).filter(
    ({ id }) => id < 1000,
  );
  // Keep the original sole Super Admin and ID allocation topology for these transaction cases.
  const initial = createAuthorizationSeed(
    fixtures.accounts.filter(({ id }) => id <= 6),
    fixtures.availableRoles,
    new Date(start).toISOString(),
  );
  const store = new MemoryAuthorizationRepository(
    initial,
    customers,
    { customer: 100, account: 200 },
    authenticationPolicy.auditLimit,
  );
  const authorization = new AuthorizationService(store, directory);
  const secrets = createAuthenticationSecrets(randomBytes(32));
  const messages: Parameters<IOtpDelivery["send"]>[0][] = [];
  let now = start;
  const clock = () => now;
  const advance = (milliseconds: number) => {
    now += milliseconds;
  };
  const users = await directory.classify(initial);
  const current = async () => directory.classify(await store.read());
  const accounts: IAuthenticationAccounts = {
    byMobile: async (mobile) =>
      (await current()).find((user) => normalizeAuthenticationMobile(user.mobile) === mobile),
    byId: async (id) => (await current()).find((user) => user.id === id),
  };
  const delivery: IOtpDelivery = {
    async send(message) {
      messages.push(message);
    },
  };
  const challenges = new AuthenticationChallenges(
    store.authentication,
    accounts,
    secrets,
    delivery,
    authenticationPolicy,
    clock,
  );
  const verification = new ProvisioningVerification(
    store,
    challenges,
    secrets,
    directory,
    authorization,
    provisioningPolicy,
    clock,
  );
  const onboarding = new AccountProvisioning(store, directory, authorization, secrets, clock);
  const administration = new ProvisioningAdministration(
    store,
    authorization,
    directory,
    provisioningPolicy,
    clock,
  );
  const grants = new AuthorizationAdministration(store, authorization, directory, () =>
    new Date(now).toISOString(),
  );
  const queries = new ProvisioningQueries(store, authorization, types, provisioningGrid, clock);
  const identity = (id: number): AuthenticatedIdentity | null => {
    const user = users.find((candidate) => candidate.id === id);
    return user ? { source: "session", user } : null;
  };
  const admin = (action: ProvisioningAdminAction, input: unknown, actor = 1) =>
    administration.execute(async () => identity(actor), action, input);
  async function startOtp(purpose: ProvisioningPurpose, mobile: string) {
    const result = await verification.request(purpose, { mobile }, source);
    if (!result.ok) throw new Error(result.code);
    return { challengeId: result.id, source };
  }
  /** Uses mailbox delivery addressed to one current synthetic challenge. */
  function code(challengeId: string) {
    const message = messages.find(({ id }) => id === challengeId);
    if (!message) throw new Error("Expected synthetic delivery.");
    return message.code;
  }
  async function proof(purpose: ProvisioningPurpose, mobile: string): Promise<ProvisioningProof> {
    const context = await startOtp(purpose, mobile);
    const result = await verification.verify(
      purpose,
      { mobile, otp: code(context.challengeId) },
      context,
    );
    if (!result.ok) throw new Error(result.code);
    return { challengeId: context.challengeId, token: result.token };
  }
  async function credentials() {
    const rsa = await generateKeyPair("RS256", { extractable: true });
    const jwt = await loadJoseJwtTokenService({
      issuer: "provisioning-fixture",
      audience: "provisioning-fixture",
      activeKeyId: "test",
      ttlSeconds: 900,
      privateKey: await exportPKCS8(rsa.privateKey),
      publicKey: await exportSPKI(rsa.publicKey),
      previousPublicKeys: {},
    });
    const sessions = new AuthenticationSessions(
      store.authentication,
      accounts,
      secrets,
      jwt,
      authenticationPolicy,
      clock,
    );
    const credentialService = new AuthenticationCredentials(
      store.authentication,
      accounts,
      secrets,
      challenges,
      sessions,
      authenticationPolicy,
      await secrets.hashPassword("unused fixture check"),
      clock,
    );
    return { sessions, credentials: credentialService };
  }
  return {
    store,
    initial,
    verification,
    onboarding,
    grants,
    accounts,
    admin,
    queries,
    challenges,
    identity,
    messages,
    startOtp,
    code,
    proof,
    clock,
    advance,
    credentials,
  };
}

describe("verified account provisioning", () => {
  it("withdraws a pending invitation and denies reactivation of a never-verified account", async () => {
    const f = await fixture();
    const { id } = await f.admin("account.provisionStaff", {
      name: "Withdrawn staff",
      mobile: staffMobile,
      roleIds: [204],
    });
    const proof = await f.proof("activation", staffMobile);
    await f.admin("account.deactivate", { id });
    expect(await f.queries.detail(f.identity(1), id)).toMatchObject({
      status: AccountStatus.INACTIVE,
      reactivationEligible: false,
    });
    await expect(
      f.onboarding.complete("activation", passwordInput(staffMobile), proof),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(f.admin("account.reactivate", { id })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await f.accounts.byId(id)).toBeUndefined();
  });

  it("atomically registers a verified customer with normalized mobile, first password and protected role", async () => {
    const f = await fixture();
    const proof = await f.proof("registration", "۰۹۱۰ ۰۰۰ ۰۰۰۱");
    f.advance(6 * 60_000);
    const account = await f.onboarding.complete(
      "registration",
      registeredInput(customerMobile),
      proof,
    );
    expect(account.id).toBe(201);
    expect((await f.store.read()).audit).toContainEqual(
      expect.objectContaining({
        actorId: null,
        action: "assignment.userRoleGrant",
        after: { userId: 201, roleId: 203 },
      }),
    );
    const user = await f.accounts.byMobile(customerMobile);
    expect(user).toMatchObject({
      name: "synthetic customer",
      accountType: AccountType.CUSTOMER,
      roles: ["Customer"],
      customerId: 101,
    });
    expect((await f.store.readCustomers()).find(({ id }) => id === 101)).toMatchObject({
      id: 101,
      active: true,
      priceList: "retail",
      debt: "0",
    });
    const hash = await f.store.authentication.execute(f.clock(), (tx) =>
      tx.passwordHash(account.id),
    );
    expect(hash).toMatch(/^\$argon2id\$/);
    const auth = await f.credentials();
    expect(
      await auth.credentials.loginWithPassword({ mobile: customerMobile, password }),
    ).toMatchObject({
      ok: true,
      user: { id: account.id },
    });
    await expect(
      f.onboarding.complete("registration", registeredInput(customerMobile), proof),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }, 30_000);

  it("protects global normalized uniqueness against delegated provisioning and concurrent signup", async () => {
    const f = await fixture();
    const duplicate = await f.startOtp("registration", "+۱ (۲۰۲) ۵۵۵-۰۱۰۰");
    expect(f.messages.some(({ id }) => id === duplicate.challengeId)).toBe(false);
    await expect(
      f.admin("account.provisionCustomer", { name: "Duplicate", mobile: "+1 (202) 555-0100" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const proof = await f.proof("registration", customerMobile);
    const results = await Promise.allSettled([
      f.onboarding.complete("registration", registeredInput(customerMobile), proof),
      f.admin("account.provisionStaff", {
        name: "Competing staff",
        mobile: "09100000001",
        roleIds: [204],
      }),
    ]);
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(
      (await f.store.read()).accounts.filter(({ mobile }) => mobile === customerMobile),
    ).toHaveLength(1);
  }, 30_000);

  it("binds proofs to purpose, mobile and browser, rejects forged fields, and enforces grant expiry", async () => {
    const f = await fixture();
    const context = await f.startOtp("registration", customerMobile);
    const otp = f.code(context.challengeId);
    expect(
      await f.verification.verify("activation", { mobile: customerMobile, otp }, context),
    ).toMatchObject({ ok: false });
    const auth = await f.credentials();
    expect(
      await auth.credentials.loginWithOtp({ mobile: customerMobile, otp }, context),
    ).toMatchObject({ ok: false });
    const attempts = await Promise.all([
      f.verification.verify("registration", { mobile: customerMobile, otp }, context),
      f.verification.verify("registration", { mobile: customerMobile, otp }, context),
    ]);
    const valid = attempts.find((attempt) => attempt.ok);
    expect(attempts.filter(({ ok }) => ok)).toHaveLength(1);
    if (!valid?.ok) throw new Error("Missing grant.");
    const proof = { challengeId: context.challengeId, token: valid.token };
    await expect(
      f.onboarding.complete("registration", registeredInput(customerMobile), {
        ...proof,
        challengeId: "a".repeat(43),
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      f.onboarding.complete(
        "registration",
        { ...registeredInput(customerMobile), isSuperAdmin: true },
        proof,
      ),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(
      f.onboarding.complete("registration", registeredInput(staffMobile), proof),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    f.advance(provisioningPolicy.verificationMs);
    await expect(
      f.onboarding.complete("registration", registeredInput(customerMobile), proof),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }, 30_000);

  it("keeps recipients pending until activation and renews only expired invitations without reviving old proof", async () => {
    const f = await fixture();
    const input = { name: "Synthetic Staff", mobile: staffMobile, roleIds: [204] };
    await expect(f.admin("account.provisionStaff", input, 999)).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
    await expect(f.admin("account.provisionStaff", input, 6)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      f.admin("account.provisionStaff", { ...input, roleIds: [203] }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const { id } = await f.admin("account.provisionStaff", input);
    expect(await f.accounts.byId(id)).toBeUndefined();
    expect(await f.queries.detail(f.identity(1), id)).toMatchObject({
      status: AccountStatus.PENDING_ACTIVATION,
      invitationExpiresAt: start + provisioningPolicy.invitationMs,
    });
    expect(await f.challenges.request(staffMobile, "login", source)).toMatchObject({ ok: true });
    expect(f.messages).toHaveLength(0);
    await expect(f.admin("account.reactivate", { id })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(f.admin("account.renewInvitation", { id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    f.advance(provisioningPolicy.invitationMs - 180_000);
    await f.startOtp("activation", staffMobile);
    f.advance(authenticationPolicy.resendMs);
    const proof = await f.proof("activation", staffMobile);
    expect((await f.queries.detail(f.identity(1), id)).invitationExpiresAt).toBe(
      start + provisioningPolicy.invitationMs,
    );
    f.advance(120_000);
    await expect(
      f.onboarding.complete("activation", passwordInput(staffMobile), proof),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await f.admin("account.renewInvitation", { id });
    const fresh = await f.proof("activation", staffMobile);
    await f.onboarding.complete("activation", passwordInput(staffMobile), fresh);
    expect(await f.accounts.byId(id)).toMatchObject({
      accountType: AccountType.STAFF,
      roles: ["Accountant"],
    });
  }, 30_000);

  it("requires current delegated staff authority at activation and allows only the fixed customer role", async () => {
    const f = await fixture();
    const actor = async () => f.identity(1);
    const { id: roleId } = await f.grants.execute(actor, "role.create", {
      code: "AccountClerk",
      label: "Account Clerk",
      description: "",
      accountTypeId: 101,
    });
    for (const code of ["accounts.provisionStaff", "accounts.provisionCustomer"]) {
      const permissionId = f.initial.permissions.find((permission) => permission.code === code)?.id;
      await f.grants.execute(actor, "assignment.rolePermissionGrant", { roleId, permissionId });
    }
    await f.grants.execute(actor, "assignment.userRoleGrant", { userId: 6, roleId });
    await expect(
      f.admin("account.provisionStaff", { name: "Seller", mobile: staffMobile, roleIds: [202] }, 6),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await f.admin(
      "account.provisionStaff",
      { name: "Accountant", mobile: staffMobile, roleIds: [204] },
      6,
    );
    const customer = await f.admin(
      "account.provisionCustomer",
      { name: "Customer", mobile: customerMobile },
      6,
    );
    await f.onboarding.complete(
      "activation",
      passwordInput(customerMobile),
      await f.proof("activation", customerMobile),
    );
    expect(await f.accounts.byId(customer.id)).toMatchObject({ roles: ["Customer"] });
    const staffProof = await f.proof("activation", staffMobile);
    await f.grants.execute(actor, "assignment.userRoleRevoke", { userId: 6, roleId });
    await expect(
      f.onboarding.complete("activation", passwordInput(staffMobile), staffProof),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }, 30_000);

  it("requires an explicit reviewed link before opening any existing unowned customer history", async () => {
    const f = await fixture();
    const legacy = (await f.store.readCustomers()).find(({ id }) => id === 3);
    if (!legacy) throw new Error("Missing customer fixture.");
    const mobile = normalizeAuthenticationMobile(legacy.mobile);
    const proof = await f.proof("registration", mobile);
    await expect(
      f.onboarding.complete("registration", registeredInput(mobile), proof),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      f.admin("account.provisionCustomer", { name: "Review", mobile, existingCustomerId: 1 }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const { id } = await f.admin("account.provisionCustomer", {
      name: "Review",
      mobile,
      existingCustomerId: 3,
    });
    expect(await f.accounts.byId(id)).toBeUndefined();
    await f.onboarding.complete(
      "activation",
      passwordInput(mobile),
      await f.proof("activation", mobile),
    );
    expect(await f.accounts.byId(id)).toMatchObject({ customerId: 3 });
    expect((await f.store.readCustomers()).find(({ id }) => id === 3)).toEqual(legacy);
    await expect(
      f.admin("account.provisionCustomer", { name: "Duplicate", mobile, existingCustomerId: 3 }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  }, 30_000);

  it("revokes every session and recovery proof on deactivation, then requires new sign-in after reactivation", async () => {
    const f = await fixture();
    const { id } = await f.onboarding.complete(
      "registration",
      registeredInput(customerMobile),
      await f.proof("registration", customerMobile),
    );
    const auth = await f.credentials();
    const login = () => auth.credentials.loginWithPassword({ mobile: customerMobile, password });
    const sessions = await Promise.all([login(), login()]);
    const recovery = await f.challenges.request(customerMobile, "recovery", source);
    if (!recovery.ok) throw new Error("Expected recovery challenge.");
    const grant = await auth.credentials.verifyRecovery(
      { mobile: customerMobile, otp: f.code(recovery.id) },
      { source, challengeId: recovery.id },
    );
    if (!grant.ok) throw new Error("Expected recovery grant.");
    await f.admin("account.deactivate", { id });
    expect(await login()).toMatchObject({ ok: false });
    await f.admin("account.reactivate", { id });
    expect(await auth.credentials.resetPassword(grant.token, { password })).toMatchObject({
      ok: false,
    });
    for (const session of sessions) {
      if (!session.ok) throw new Error("Expected session.");
      expect(await auth.sessions.resolve(session.accessToken)).toBeNull();
      expect(await auth.sessions.rotate(session.refreshToken)).toMatchObject({ ok: false });
    }
    expect(await login()).toMatchObject({ ok: true });
  }, 30_000);

  it("protects the Super Admin invariant and atomic rollback across account, customer and audit repositories", async () => {
    const f = await fixture();
    await expect(f.admin("account.deactivate", { id: 1 })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    const baseline = await f.store.read();
    const beforeCustomers = await f.store.readCustomers();
    await expect(
      f.store.transact(f.clock(), async (tx) => {
        const customer = tx.insertCustomer({
          name: "Rollback",
          mobile: customerMobile,
          active: true,
          type: "individual",
          group: "Retail",
          priceList: "retail",
          debt: "0",
          creditLimit: "0",
          offerBps: 0,
        });
        const account = tx.insertAccount({
          name: "Rollback",
          mobile: customerMobile,
          accountTypeId: 102,
          customerId: customer.id,
          status: AccountStatus.ACTIVE,
          origin: "provisioned",
          isSuperAdmin: false,
        });
        await tx.authentication.setPasswordHash(account.id, "discarded-test-hash");
        tx.authorization.appendAudit({
          actorId: 1,
          action: "rollback.probe",
          at: new Date(start).toISOString(),
          outcome: "applied",
          resourceId: account.id,
        });
        throw new Error("Rejected transaction.");
      }),
    ).rejects.toThrow("Rejected transaction.");
    expect(await f.store.read()).toEqual(baseline);
    expect(await f.store.readCustomers()).toEqual(beforeCustomers);
    expect(
      await f.store.authentication.execute(f.clock(), (tx) => tx.passwordHash(201)),
    ).toBeUndefined();
    await expect(f.queries.detail(f.identity(6), 1)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const view = await f.queries.detail(f.identity(1), 1);
    expect(view).toMatchObject({ status: AccountStatus.ACTIVE, isSuperAdmin: true });
    expect(JSON.stringify(view)).not.toContain("mobile");
  });
});
