import type { AuthenticationContext } from "@/application/dto/authentication";
import type {
  IProvisioningRepository,
  IProvisioningTransaction,
  ProvisioningPurpose,
} from "@/application/interfaces/account-provisioning-repository";
import type { IAuthenticationSecrets } from "@/application/interfaces/authentication-security";
import { otpLoginSchema, otpRequestSchema } from "@/application/validation/authentication";
import type { AuthenticationChallenges, ChallengeBinding } from "./authentication-challenges";
import type { AuthorizationDirectory } from "./authorization-directory";
import { isAuthorizationError, type AuthorizationService } from "./authorization-service";
import {
  accountWithMobile,
  eligibleInvitation,
  type ProvisioningPolicy,
} from "./provisioning-policy";

const invalid = { ok: false, code: "INVALID_CREDENTIALS" } as const;

/** Issues registration and activation proofs through the inherited OTP limits and transaction boundary. */
export class ProvisioningVerification {
  constructor(
    private readonly repository: IProvisioningRepository,
    private readonly challenges: AuthenticationChallenges,
    private readonly secrets: IAuthenticationSecrets,
    private readonly directory: AuthorizationDirectory,
    private readonly authorization: AuthorizationService,
    private readonly policy: ProvisioningPolicy,
    private readonly clock: () => number,
  ) {}

  /** Replies uniformly and delivers only when the current workflow subject is eligible. */
  async request(purpose: ProvisioningPurpose, body: unknown, source: string) {
    const input = otpRequestSchema.safeParse(body);
    if (!input.success) return invalid;
    const { mobile } = input.data;
    const issued = await this.repository.transact(this.clock(), async (tx) => {
      const result = await this.challenges.issue(tx.authentication, mobile, purpose, source, () =>
        this.binding(tx, purpose, mobile),
      );
      if (result.ok) tx.clearWorkflowGrants(mobile, purpose);
      return result;
    });
    return this.challenges.deliver(issued);
  }

  /** Consumes one challenge and issues one browser-bound grant with an independent deadline. */
  async verify(purpose: ProvisioningPurpose, body: unknown, context: AuthenticationContext) {
    const input = otpLoginSchema.safeParse(body);
    if (!input.success) return invalid;
    const { mobile } = input.data;
    return this.repository.transact(this.clock(), async (tx) => {
      const result = await this.challenges.verifyBound(
        tx.authentication,
        input.data,
        purpose,
        context,
        () => this.binding(tx, purpose, mobile),
      );
      if (!result.ok || !context.challengeId) return invalidOrLimited(result);
      const token = this.secrets.opaqueToken();
      const expiresAt = this.clock() + this.policy.verificationMs;
      tx.saveGrant(this.secrets.tokenHash(token), {
        purpose,
        mobile,
        challengeId: context.challengeId,
        expiresAt,
        ...result.binding,
      });
      return { ok: true, token, expiresAt } as const;
    });
  }

  /** Resolves a new mobile or a still-authorized invitation without disclosing account eligibility. */
  private async binding(
    tx: IProvisioningTransaction,
    purpose: ProvisioningPurpose,
    mobile: string,
  ): Promise<ChallengeBinding | undefined> {
    const account = accountWithMobile(tx.authorization.snapshot(), mobile);
    if (purpose === "registration") return account ? undefined : {};
    if (!account) return undefined;
    try {
      const invitation = await eligibleInvitation(
        this.authorization,
        this.directory,
        tx,
        account,
        this.clock(),
      );
      return invitation
        ? { accountId: account.id, invitationRevision: invitation.revision }
        : undefined;
    } catch (error) {
      if (isAuthorizationError(error) && error.code !== "UNAVAILABLE") return undefined;
      throw error;
    }
  }
}

/** Keeps the existing retry response for a shared rate limit. */
function invalidOrLimited(result: { ok: boolean; code?: string }) {
  return result.code === "RATE_LIMITED" ? ({ ok: false, code: "RATE_LIMITED" } as const) : invalid;
}
