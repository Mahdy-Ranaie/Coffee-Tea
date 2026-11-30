import type { AuthenticationContext, OtpLoginInput } from "@/application/dto/authentication";
import type {
  AuthenticationPolicy,
  IAuthenticationAccounts,
  IAuthenticationSecrets,
  IOtpDelivery,
} from "@/application/interfaces/authentication-security";
import type {
  IAuthenticationRepository,
  IAuthenticationTransaction,
  AuthenticationOtpPurpose,
  OtpChallenge,
  OtpPurpose,
} from "@/application/interfaces/session-repository";
import { authenticationMobileSchema } from "@/application/validation/authentication";
import { authenticationRateKey, chargeAuthenticationRate } from "./authentication-limits";

const limited = { ok: false, code: "RATE_LIMITED" } as const;
const invalid = { ok: false, code: "INVALID_CREDENTIALS" } as const;

/** An eligible workflow subject bound into the challenge and its verifier. */
export type ChallengeBinding = { accountId?: number; invitationRevision?: number };

/** Internal issue result passed to the trusted delivery adapter after successful publication. */
export type IssuedChallenge =
  | { ok: false; code: "RATE_LIMITED" }
  | { ok: true; challenge: OtpChallenge; code: string; deliver: boolean };

/** Issues and verifies bound authentication and provisioning challenges with shared limits. */
export class AuthenticationChallenges {
  constructor(
    private readonly repository: IAuthenticationRepository,
    private readonly accounts: IAuthenticationAccounts,
    private readonly secrets: IAuthenticationSecrets,
    private readonly delivery: IOtpDelivery,
    private readonly policy: AuthenticationPolicy,
    private readonly clock: () => number,
  ) {}

  /** Issues an opaque challenge for every valid mobile, with delivery limited to eligible accounts. */
  async request(input: string, purpose: AuthenticationOtpPurpose, source: string) {
    const parsed = authenticationMobileSchema.safeParse(input);
    if (!parsed.success) return invalid;
    const mobile = parsed.data;
    const issued = await this.repository.execute(this.clock(), (tx) =>
      this.issue(tx, mobile, purpose, source, async () => {
        const account = await this.accounts.byMobile(mobile);
        return account ? { accountId: account.id } : undefined;
      }),
    );
    return this.deliver(issued);
  }

  /** Issues a challenge inside the caller's transaction, including a generic undeliverable challenge. */
  async issue(
    tx: IAuthenticationTransaction,
    mobile: string,
    purpose: OtpPurpose,
    source: string,
    eligible: () => Promise<ChallengeBinding | undefined>,
  ): Promise<IssuedChallenge> {
    const at = this.clock();
    const sourceKey = authenticationRateKey(this.secrets, "otp-issue-source", source);
    const mobileKey = authenticationRateKey(this.secrets, "otp-issue-mobile", mobile);
    const previous = await tx.challenge(mobile, purpose);
    if (
      !(await chargeAuthenticationRate(
        tx,
        sourceKey,
        at,
        this.policy.throttleMs,
        this.policy.sourceOtpRequests,
      )) ||
      (previous && previous.issuedAt + this.policy.resendMs > at) ||
      !(await chargeAuthenticationRate(
        tx,
        mobileKey,
        at,
        this.policy.throttleMs,
        this.policy.mobileOtpRequests,
      ))
    ) {
      await tx.audit({ kind: "otp.issue", result: "limited", at });
      return limited;
    }
    const binding = await eligible();
    const code = this.secrets.otp(this.policy.otpDigits);
    const challenge = {
      id: this.secrets.opaqueToken(),
      mobile,
      purpose,
      accountId: binding?.accountId,
      invitationRevision: binding?.invitationRevision,
      issuedAt: at,
      expiresAt: at + this.policy.otpMs,
      attempts: 0,
      consumed: false,
      digest: "",
    };
    challenge.digest = this.digest(challenge, code);
    await tx.saveChallenge(challenge);
    await tx.audit({ kind: "otp.issue", result: "success", accountId: binding?.accountId, at });
    return { ok: true, challenge, code, deliver: binding !== undefined };
  }

  /** Delivers only after challenge publication and returns the public-safe challenge metadata. */
  async deliver(issued: IssuedChallenge) {
    if (!issued.ok) return issued;
    const { id, mobile, purpose, expiresAt, accountId } = issued.challenge;
    if (issued.deliver) {
      try {
        await this.delivery.send({ id, mobile, purpose, code: issued.code, expiresAt });
      } catch {
        await this.repository.execute(this.clock(), (tx) =>
          tx.audit({
            kind: "otp.issue",
            result: "failed",
            accountId,
            at: this.clock(),
            reason: "unavailable",
          }),
        );
      }
    }
    return { ok: true, id, expiresAt, resendSeconds: this.policy.resendMs / 1000 } as const;
  }

  /** Consumes a valid code in the same transaction as its session or recovery grant. */
  async verify(
    tx: IAuthenticationTransaction,
    input: OtpLoginInput,
    purpose: AuthenticationOtpPurpose,
    context: AuthenticationContext,
  ) {
    const result = await this.verifyBound(tx, input, purpose, context, async () => {
      const account = await this.accounts.byMobile(input.mobile);
      return account ? { accountId: account.id, account } : undefined;
    });
    return result.ok
      ? ({
          ok: true,
          account: result.binding.account,
          expiresAt: result.expiresAt,
        } as const)
      : result;
  }

  /** Consumes one current challenge only if its browser, purpose and subject still match. */
  async verifyBound<Binding extends ChallengeBinding>(
    tx: IAuthenticationTransaction,
    input: OtpLoginInput,
    purpose: OtpPurpose,
    context: AuthenticationContext,
    eligible: () => Promise<Binding | undefined>,
  ) {
    const at = this.clock();
    const kind = purpose === "login" ? "otp.verify" : (`${purpose}.verify` as const);
    const sourceKey = authenticationRateKey(this.secrets, "otp-verify-source", context.source);
    if (
      !(await chargeAuthenticationRate(
        tx,
        sourceKey,
        at,
        this.policy.throttleMs,
        this.policy.sourceOtpVerifications,
      ))
    ) {
      await tx.audit({ kind, result: "limited", at });
      return limited;
    }
    const challenge = await tx.challenge(input.mobile, purpose);
    const reason = this.unusable(challenge, context, at);
    if (!challenge || reason) {
      await tx.audit({ kind, result: "failed", accountId: challenge?.accountId, reason, at });
      return invalid;
    }

    const attempts = challenge.attempts + 1;
    const correct = this.secrets.matchesDigest(this.digest(challenge, input.otp), challenge.digest);
    const binding = correct ? await eligible() : undefined;
    const verified =
      binding &&
      binding.accountId === challenge.accountId &&
      binding.invitationRevision === challenge.invitationRevision &&
      challenge.expiresAt > this.clock();
    await tx.saveChallenge({ ...challenge, attempts, consumed: Boolean(verified) });
    if (!verified || !binding) {
      await tx.audit({
        kind,
        result: "failed",
        accountId: challenge.accountId,
        at,
        reason: "invalid",
      });
      return invalid;
    }
    await tx.audit({ kind, result: "success", accountId: binding.accountId, at });
    return { ok: true, binding, expiresAt: challenge.expiresAt } as const;
  }

  /** Includes the invitation revision and account, where present, in the keyed verifier. */
  private digest(challenge: OtpChallenge, code: string) {
    return this.secrets.otpDigest([
      challenge.purpose,
      challenge.id,
      challenge.mobile,
      code,
      String(challenge.accountId ?? ""),
      String(challenge.invitationRevision ?? ""),
    ]);
  }

  /** Distinguishes expired, superseded and exhausted challenges for protected audit only. */
  private unusable(
    challenge: OtpChallenge | undefined,
    context: AuthenticationContext,
    at: number,
  ) {
    if (!challenge || challenge.consumed) return "invalid";
    if (challenge.id !== context.challengeId) return "superseded";
    if (challenge.expiresAt <= at) return "expired";
    if (challenge.attempts >= this.policy.otpAttempts) return "attempt_limit";
    return undefined;
  }
}
