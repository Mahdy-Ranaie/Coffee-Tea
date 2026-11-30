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
  OtpChallenge,
  OtpPurpose,
} from "@/application/interfaces/session-repository";
import { authenticationMobileSchema } from "@/application/validation/authentication";
import { authenticationRateKey, chargeAuthenticationRate } from "./authentication-limits";

const limited = { ok: false, code: "RATE_LIMITED" } as const;
const invalid = { ok: false, code: "INVALID_CREDENTIALS" } as const;

/** Issues bound challenges and consumes verified login or recovery codes once. */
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
  async request(input: string, purpose: OtpPurpose, source: string) {
    const parsed = authenticationMobileSchema.safeParse(input);
    if (!parsed.success) return invalid;
    const mobile = parsed.data;
    const issued = await this.repository.execute(this.clock(), async (tx) => {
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
      const account = await this.accounts.byMobile(mobile);
      const code = this.secrets.otp(this.policy.otpDigits);
      const id = this.secrets.opaqueToken();
      const expiresAt = at + this.policy.otpMs;
      const challenge = {
        id,
        mobile,
        purpose,
        accountId: account?.id,
        issuedAt: at,
        expiresAt,
        attempts: 0,
        consumed: false,
        digest: this.secrets.otpDigest([purpose, id, mobile, code]),
      };
      await tx.saveChallenge(challenge);
      await tx.audit({ kind: "otp.issue", result: "success", accountId: account?.id, at });
      return { ok: true, challenge, code } as const;
    });
    if (!issued.ok) return issued;
    const { id, expiresAt, accountId } = issued.challenge;
    if (accountId !== undefined) {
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
    purpose: OtpPurpose,
    context: AuthenticationContext,
  ) {
    const at = this.clock();
    const kind = purpose === "login" ? "otp.verify" : "recovery.verify";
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
    const digest = this.secrets.otpDigest([purpose, challenge.id, input.mobile, input.otp]);
    const correct = this.secrets.matchesDigest(digest, challenge.digest);
    const account = correct ? await this.accounts.byMobile(input.mobile) : undefined;
    const verified =
      account && account.id === challenge.accountId && challenge.expiresAt > this.clock();
    await tx.saveChallenge({ ...challenge, attempts, consumed: Boolean(verified) });
    if (!verified || !account) {
      await tx.audit({
        kind,
        result: "failed",
        accountId: challenge.accountId,
        at,
        reason: "invalid",
      });
      return invalid;
    }
    await tx.audit({ kind, result: "success", accountId: account.id, at });
    return { ok: true, account, expiresAt: challenge.expiresAt } as const;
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
