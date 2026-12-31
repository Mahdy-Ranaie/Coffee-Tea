import type {
  AuthenticationContext,
  OwnPasswordChangeResult,
  OtpLoginInput,
  PasswordLoginInput,
} from "@/application/dto/authentication";
import type {
  AuthenticationPolicy,
  IAuthenticationAccounts,
  IAuthenticationSecrets,
} from "@/application/interfaces/authentication-security";
import type { ILoginService } from "@/application/interfaces/login-service";
import type { IAuthenticationRepository } from "@/application/interfaces/session-repository";
import {
  otpLoginSchema,
  passwordLoginSchema,
  resetPasswordSchema,
  changeOwnPasswordSchema,
} from "@/application/validation/authentication";
import type { AuthenticationChallenges } from "./authentication-challenges";
import { authenticationRateKey, chargeAuthenticationRate } from "./authentication-limits";
import {
  type AuthenticationSessions,
  isOpaqueAuthenticationToken,
  type SessionOutcome,
} from "./authentication-sessions";

const invalid = { ok: false, code: "INVALID_CREDENTIALS" } as const;
const limited = { ok: false, code: "RATE_LIMITED" } as const;
const unspecified = { source: "unspecified" };

/** Coordinates password login, OTP login and password recovery with atomic server-side state changes. */
export class AuthenticationCredentials implements ILoginService {
  constructor(
    private readonly repository: IAuthenticationRepository,
    private readonly accounts: IAuthenticationAccounts,
    private readonly secrets: IAuthenticationSecrets,
    private readonly challenges: AuthenticationChallenges,
    private readonly sessions: AuthenticationSessions,
    private readonly policy: AuthenticationPolicy,
    private readonly dummyPasswordHash: string,
    private readonly clock: () => number,
  ) {}

  /** Verifies eligible accounts and uses a dummy hash for unknown or uninitialized credentials. */
  async loginWithPassword(
    input: PasswordLoginInput,
    context: AuthenticationContext = unspecified,
  ): Promise<SessionOutcome> {
    const parsed = passwordLoginSchema.safeParse(input);
    if (!parsed.success) return invalid;
    const { mobile, password } = parsed.data;
    return this.repository.execute(this.clock(), async (tx) => {
      const at = this.clock();
      const sourceKey = authenticationRateKey(this.secrets, "password-source", context.source);
      const mobileKey = authenticationRateKey(this.secrets, "password-mobile", mobile);
      const current = await tx.counter(mobileKey);
      const active = current && current.expiresAt > at ? current : undefined;
      if (
        !(await chargeAuthenticationRate(
          tx,
          sourceKey,
          at,
          this.policy.throttleMs,
          this.policy.sourcePasswordAttempts,
        )) ||
        (active?.blockedUntil !== undefined && active.blockedUntil > at)
      ) {
        await tx.audit({ kind: "password.login", result: "limited", at });
        return limited;
      }
      const user = await this.accounts.byMobile(mobile);
      const stored = user ? await tx.passwordHash(user.id) : undefined;
      const verified = await this.secrets.verifyPassword(
        stored ?? this.dummyPasswordHash,
        password,
      );
      if (!user || !stored || !verified) {
        const count = (active?.count ?? 0) + 1;
        const locked = count >= this.policy.passwordAttempts;
        const expiresAt = locked
          ? at + this.policy.throttleMs
          : (active?.expiresAt ?? at + this.policy.throttleMs);
        await tx.saveCounter(mobileKey, {
          count,
          expiresAt,
          ...(locked ? { blockedUntil: expiresAt } : {}),
        });
        await tx.audit({
          kind: "password.login",
          result: "failed",
          accountId: user?.id,
          at,
          reason: "invalid",
        });
        if (locked)
          await tx.audit({ kind: "password.login", result: "limited", accountId: user?.id, at });
        return locked ? limited : invalid;
      }
      await tx.saveCounter(mobileKey);
      const session = await this.sessions.issue(tx, user);
      await tx.audit({ kind: "password.login", result: "success", accountId: user.id, at });
      return session;
    });
  }

  /** Exchanges a bound login challenge and code for an independent session. */
  async loginWithOtp(
    input: OtpLoginInput,
    context: AuthenticationContext = unspecified,
  ): Promise<SessionOutcome> {
    const parsed = otpLoginSchema.safeParse(input);
    if (!parsed.success) return invalid;
    return this.repository.execute(this.clock(), async (tx) => {
      const result = await this.challenges.verify(tx, parsed.data, "login", context);
      return result.ok ? this.sessions.issue(tx, result.account) : result;
    });
  }

  /** Issues a short-lived recovery grant in the transaction that consumes its OTP. */
  async verifyRecovery(input: OtpLoginInput, context: AuthenticationContext) {
    const parsed = otpLoginSchema.safeParse(input);
    if (!parsed.success) return invalid;
    return this.repository.execute(this.clock(), async (tx) => {
      const result = await this.challenges.verify(tx, parsed.data, "recovery", context);
      if (!result.ok) return result;
      const token = this.secrets.opaqueToken();
      await tx.saveRecovery(this.secrets.tokenHash(token), {
        accountId: result.account.id,
        expiresAt: result.expiresAt,
      });
      return { ok: true, token, expiresAt: result.expiresAt } as const;
    });
  }

  /** Replaces only the authenticated account's credential and retires its proofs in one transaction. */
  async changeOwnPassword(
    access: string | undefined,
    input: unknown,
    context: AuthenticationContext,
  ): Promise<OwnPasswordChangeResult> {
    const parsed = changeOwnPasswordSchema.safeParse(input);
    if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
    return this.repository.execute(this.clock(), async (tx) => {
      const session = await this.sessions.resolveForMutation(tx, access);
      if (!session) return { ok: false, code: "UNAUTHENTICATED" };
      const accountId = session.user.id;
      const now = this.clock();
      const sourceKey = authenticationRateKey(
        this.secrets,
        "password-change-source",
        context.source,
      );
      const accountKey = authenticationRateKey(
        this.secrets,
        "password-change-account",
        String(accountId),
      );
      const sourceAllowed = await chargeAuthenticationRate(
        tx,
        sourceKey,
        now,
        this.policy.throttleMs,
        this.policy.sourcePasswordAttempts,
      );
      const allowed =
        sourceAllowed &&
        (await chargeAuthenticationRate(
          tx,
          accountKey,
          now,
          this.policy.throttleMs,
          this.policy.passwordAttempts,
        ));
      if (!allowed) {
        await tx.audit({ kind: "password.change", result: "limited", accountId, at: now });
        return limited;
      }
      const stored = await tx.passwordHash(accountId);
      const matches = await this.secrets.verifyPassword(
        stored ?? this.dummyPasswordHash,
        parsed.data.currentPassword,
      );
      if (!stored || !matches) {
        await tx.audit({
          kind: "password.change",
          result: "failed",
          accountId,
          at: this.clock(),
          reason: "invalid",
        });
        return invalid;
      }
      const hash = await this.secrets.hashPassword(parsed.data.newPassword);
      const at = this.clock();
      if (session.expiresAt <= at) {
        await tx.audit({
          kind: "password.change",
          result: "failed",
          accountId,
          at,
          reason: "expired",
        });
        return { ok: false, code: "UNAUTHENTICATED" };
      }
      await tx.setPasswordHash(accountId, hash);
      await tx.revokeAccount(accountId);
      await tx.clearRecoveryAndChallenges(accountId);
      await tx.audit({ kind: "session.revoke", result: "success", accountId, at });
      await tx.audit({ kind: "password.change", result: "success", accountId, at });
      return { ok: true };
    });
  }

  /** Sets a replacement hash and revokes every session with the same atomic recovery grant consumption. */
  async resetPassword(token: string | undefined, input: unknown) {
    const parsed = resetPasswordSchema.safeParse(input);
    if (!parsed.success) return invalid;
    return this.repository.execute(this.clock(), async (tx) => {
      const grant = isOpaqueAuthenticationToken(token)
        ? await tx.recovery(this.secrets.tokenHash(token))
        : undefined;
      const account = grant && (await this.accounts.byId(grant.accountId));
      if (!grant || !account || grant.expiresAt <= this.clock()) {
        await tx.audit({
          kind: "password.reset",
          result: "failed",
          at: this.clock(),
          reason: "invalid",
        });
        return invalid;
      }
      const hash = await this.secrets.hashPassword(parsed.data.password);
      const at = this.clock();
      if (grant.expiresAt <= at) {
        await tx.audit({
          kind: "password.reset",
          result: "failed",
          accountId: account.id,
          at,
          reason: "expired",
        });
        return invalid;
      }
      await tx.setPasswordHash(account.id, hash);
      await tx.revokeAccount(account.id);
      await tx.clearRecoveryAndChallenges(account.id);
      const mobile = passwordLoginSchema.shape.mobile.parse(account.mobile);
      await tx.saveCounter(authenticationRateKey(this.secrets, "password-mobile", mobile));
      await tx.audit({ kind: "session.revoke", result: "success", accountId: account.id, at });
      await tx.audit({ kind: "password.reset", result: "success", accountId: account.id, at });
      return { ok: true, accountId: account.id } as const;
    });
  }
}
