/**
 * Provides verified account registration and recipient activation.
 * @module account-provisioning
 */
import type {
  IProvisioningRepository,
  IProvisioningTransaction,
  ProvisioningPurpose,
} from "@/application/interfaces/account-provisioning-repository";
import type { IAuthenticationSecrets } from "@/application/interfaces/authentication-security";
import type { AuthorizationSnapshot } from "@/application/interfaces/authorization-repository";
import { AccountStatus, AccountType, type DirectoryAccount } from "@/domain/entities/account";
import { activationSchema, registrationSchema } from "@/application/validation/provisioning";
import { isOpaqueAuthenticationToken } from "./authentication-sessions";
import type { AuthorizationDirectory } from "./authorization-directory";
import { AuthorizationError, type AuthorizationService } from "./authorization-service";
import { completeCustomerAssociation, reserveCustomer } from "./provisioning-customers";
import {
  accountWithMobile,
  eligibleInvitation,
  provisionableRoles,
  requireNewMobile,
} from "./provisioning-policy";

/** Opaque proof supplied exclusively by the trusted HttpOnly cookie adapter. */
export type ProvisioningProof = Readonly<{ token?: string; challengeId?: string }>;

/** Creates a pending or active account with audited role relationships in the current draft. */
export function insertProvisionedAccount(
  tx: IProvisioningTransaction,
  snapshot: AuthorizationSnapshot,
  fields: Pick<
    DirectoryAccount,
    "name" | "mobile" | "accountTypeId" | "customerId" | "status" | "verifiedMobileAt"
  >,
  roleIds: readonly number[],
  audit: { at: string; actorId: number | null },
) {
  const account = tx.insertAccount({
    ...fields,
    origin: "provisioned",
    isSuperAdmin: false,
  });
  let sequence = snapshot.userRoles.reduce((max, row) => Math.max(max, row.id), 0);
  for (const roleId of roleIds) {
    const id = ++sequence;
    tx.authorization.saveUserRole({
      id,
      userId: account.id,
      roleId,
      assignedAt: audit.at,
      revokedAt: null,
    });
    tx.authorization.appendAudit({
      ...audit,
      action: "assignment.userRoleGrant",
      resourceId: id,
      outcome: "applied",
      after: { userId: account.id, roleId },
    });
  }
  return account;
}

/**
 * Completes onboarding only with a current proof and recipient-chosen password.
 * @serviceId account-provisioning
 */
export class AccountProvisioning {
  constructor(
    private readonly repository: IProvisioningRepository,
    private readonly directory: AuthorizationDirectory,
    private readonly authorization: AuthorizationService,
    private readonly secrets: IAuthenticationSecrets,
    private readonly clock: () => number,
  ) {}

  /**
   * Commits the verified identity, first password, customer link, role and audit together.
   * @throws AuthorizationError for invalid input/proof, duplicate identity or ineligible invitation.
   */
  async complete(purpose: ProvisioningPurpose, body: unknown, proof: ProvisioningProof) {
    if (
      !isOpaqueAuthenticationToken(proof.token) ||
      !isOpaqueAuthenticationToken(proof.challengeId)
    )
      throw new AuthorizationError("FORBIDDEN");
    const registration =
      purpose === "registration" ? registrationSchema.safeParse(body) : undefined;
    const parsed = registration ?? activationSchema.safeParse(body);
    if (!parsed.success) throw new AuthorizationError("INVALID_INPUT");
    if (registration?.success && registration.data.email !== undefined)
      throw new AuthorizationError("UNAVAILABLE");
    const { mobile, password } = parsed.data;
    const hashKey = this.secrets.tokenHash(proof.token);
    return this.repository.transact(this.clock(), async (tx) => {
      const grant = tx.grant(hashKey);
      if (
        !grant ||
        grant.mobile !== mobile ||
        grant.purpose !== purpose ||
        grant.challengeId !== proof.challengeId ||
        grant.expiresAt <= this.clock()
      )
        throw new AuthorizationError("FORBIDDEN");
      const snapshot = tx.authorization.snapshot();
      const pending = accountWithMobile(snapshot, mobile);
      if (
        (purpose === "registration" && pending) ||
        (purpose === "activation" && (!pending || pending.id !== grant.accountId))
      )
        throw new AuthorizationError("FORBIDDEN");
      const hash = await this.secrets.hashPassword(password);
      const now = this.clock();
      if (grant.expiresAt <= now) throw new AuthorizationError("FORBIDDEN");
      const at = new Date(now).toISOString();
      const account = registration?.success
        ? await this.register(tx, snapshot, registration.data.name, mobile, at)
        : await this.activate(tx, pending, grant.invitationRevision, now);
      await tx.authentication.setPasswordHash(account.id, hash);
      await tx.authentication.clearMobileChallenges(mobile);
      tx.consumeGrant(hashKey);
      tx.clearGrants(account.id, mobile);
      tx.authorization.appendAudit({
        actorId: null,
        at,
        action: purpose === "registration" ? "account.register" : "account.activate",
        outcome: "applied",
        resourceId: account.id,
        after: { status: account.status },
      });
      return { id: account.id };
    });
  }

  /** Creates a new verified customer only when the current mobile and customer record are unclaimed. */
  private async register(
    tx: IProvisioningTransaction,
    snapshot: AuthorizationSnapshot,
    name: string,
    mobile: string,
    at: string,
  ) {
    requireNewMobile(snapshot, mobile);
    const { accountTypeId, roleIds } = await provisionableRoles(
      this.directory,
      snapshot,
      AccountType.CUSTOMER,
    );
    const { customerId } = reserveCustomer(tx, name, mobile, true);
    return insertProvisionedAccount(
      tx,
      snapshot,
      {
        name,
        mobile,
        accountTypeId,
        customerId,
        status: AccountStatus.ACTIVE,
        verifiedMobileAt: Date.parse(at),
      },
      roleIds,
      { at, actorId: null },
    );
  }

  /** Revalidates the invitation, issuer, current roles and customer reservation before activation. */
  private async activate(
    tx: IProvisioningTransaction,
    account: DirectoryAccount | undefined,
    revision: number | undefined,
    now: number,
  ) {
    if (!account) throw new AuthorizationError("FORBIDDEN");
    const invitation = await eligibleInvitation(
      this.authorization,
      this.directory,
      tx,
      account,
      now,
    );
    if (!invitation || invitation.revision !== revision || invitation.expiresAt <= this.clock())
      throw new AuthorizationError("FORBIDDEN");
    if (account.customerId !== undefined)
      completeCustomerAssociation(tx, account, invitation.reservedCustomer === true);
    const active = { ...account, status: AccountStatus.ACTIVE, verifiedMobileAt: now };
    tx.setInvitation(account.id);
    tx.saveAccount(active);
    return active;
  }
}
