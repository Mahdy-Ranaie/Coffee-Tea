import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type {
  IProvisioningRepository,
  IProvisioningTransaction,
} from "@/application/interfaces/account-provisioning-repository";
import type { AuthorizationSnapshot } from "@/application/interfaces/authorization-repository";
import {
  AccountStatus,
  AccountType,
  defaultCustomerRoleCode,
  isSuperAdminNavigationRole,
  type DirectoryAccount,
} from "@/domain/entities/account";
import {
  provisioningAdminSchemas,
  type ProvisioningAdminAction,
  type ProvisioningAdminInput,
} from "@/application/validation/provisioning";
import { insertProvisionedAccount } from "./account-provisioning";
import { AuthorizationDelegation } from "./authorization-delegation";
import type { AuthorizationDirectory } from "./authorization-directory";
import {
  AuthorizationError,
  isAuthorizationError,
  requireAuthorizationAction,
  requireRemainingSuperAdmin,
  type AuthorizationContext,
  type AuthorizationService,
} from "./authorization-service";
import { completeCustomerAssociation, reserveCustomer } from "./provisioning-customers";
import {
  authorizeProvisioningRoles,
  currentProvisioningRoles,
  provisionableRoles,
  requireNewMobile,
  type ProvisioningPolicy,
} from "./provisioning-policy";

/** Controls pending invitations and active-account lifecycle through current RBAC decisions. */
export class ProvisioningAdministration {
  constructor(
    private readonly repository: IProvisioningRepository,
    private readonly authorization: AuthorizationService,
    private readonly directory: AuthorizationDirectory,
    private readonly policy: ProvisioningPolicy,
    private readonly clock: () => number,
  ) {}

  /**
   * Revalidates the verified actor inside the atomic write, recording applied and verified rejected changes.
   * @throws AuthorizationError when the actor, input, delegation or protected state is invalid.
   */
  async execute(
    identity: () => Promise<AuthenticatedIdentity | null>,
    action: ProvisioningAdminAction,
    body: unknown,
  ) {
    let actorId: number | null = null;
    try {
      return await this.repository.transact(this.clock(), async (tx) => {
        const session = await identity();
        if (!session) throw new AuthorizationError("UNAUTHENTICATED");
        actorId = session.user.id;
        const snapshot = tx.authorization.snapshot();
        const actor = await this.authorization.resolve(session, snapshot);
        requireAuthorizationAction(actor, "staff.enter");
        requireAuthorizationAction(actor, action);
        const at = this.clock();
        const changes = new DirectoryChanges(tx, snapshot, actor, this.directory, this.policy, at);
        const { account, prior } = await apply(changes, action, body);
        tx.authorization.appendAudit({
          actorId,
          at: new Date(at).toISOString(),
          action,
          outcome: "applied",
          resourceId: account.id,
          before: prior ? { status: prior.status } : undefined,
          after: { status: account.status, accountTypeId: account.accountTypeId },
        });
        return { id: account.id };
      });
    } catch (error) {
      const failure = isAuthorizationError(error) ? error : new AuthorizationError("UNAVAILABLE");
      if (actorId !== null) {
        const at = this.clock();
        await this.repository.transact(at, async ({ authorization }) => {
          authorization.appendAudit({
            actorId,
            at: new Date(at).toISOString(),
            action,
            outcome: "rejected",
            resourceId: null,
            reason: failure.code,
          });
        });
      }
      throw failure;
    }
  }
}

/** Focused changes backed by one verified actor and shared transaction. */
class DirectoryChanges {
  constructor(
    private readonly tx: IProvisioningTransaction,
    private readonly snapshot: AuthorizationSnapshot,
    private readonly actor: AuthorizationContext,
    private readonly directory: AuthorizationDirectory,
    private readonly policy: ProvisioningPolicy,
    private readonly at: number,
  ) {}

  /** Creates a pending account and invitation, with a reviewed customer link or explicitly selected staff roles. */
  async provision(
    type: AccountType,
    input:
      | ProvisioningAdminInput<"account.provisionStaff">
      | ProvisioningAdminInput<"account.provisionCustomer">,
  ) {
    requireNewMobile(this.snapshot, input.mobile);
    const { accountTypeId, roleIds } = await provisionableRoles(
      this.directory,
      this.snapshot,
      type,
      "roleIds" in input ? input.roleIds : undefined,
    );
    authorizeProvisioningRoles(this.actor, this.snapshot, type, roleIds);
    const customer =
      type === AccountType.CUSTOMER
        ? reserveCustomer(
            this.tx,
            input.name,
            input.mobile,
            false,
            "existingCustomerId" in input ? input.existingCustomerId : undefined,
          )
        : undefined;
    const { name, mobile } = input;
    const account = insertProvisionedAccount(
      this.tx,
      this.snapshot,
      {
        name,
        mobile,
        accountTypeId,
        customerId: customer?.customerId,
        status: AccountStatus.PENDING_ACTIVATION,
      },
      roleIds,
      { at: new Date(this.at).toISOString(), actorId: this.actor.user.id },
    );
    this.tx.setInvitation(account.id, {
      accountId: account.id,
      issuedBy: this.actor.user.id,
      revision: 1,
      expiresAt: this.at + this.policy.invitationMs,
      reservedCustomer: customer?.reservedCustomer,
    });
    return { account, prior: undefined };
  }

  /** Updates display metadata only for a current authorized account target. */
  changeName({ id, name }: ProvisioningAdminInput<"account.update">) {
    const prior = this.target(id);
    const account = { ...prior, name };
    this.tx.saveAccount(account);
    return { account, prior };
  }

  /** Renews an expired invitation using the renewer's current provisioning authority. */
  async renew(id: number) {
    const account = this.target(id);
    const previous = this.tx.invitation(id);
    if (
      !previous ||
      previous.expiresAt > this.at ||
      account.status !== AccountStatus.PENDING_ACTIVATION
    )
      throw new AuthorizationError("CONFLICT");
    const { type, roleIds } = await currentProvisioningRoles(
      this.directory,
      this.snapshot,
      account,
    );
    authorizeProvisioningRoles(this.actor, this.snapshot, type, roleIds);
    await this.invalidate(account);
    this.tx.setInvitation(id, {
      ...previous,
      issuedBy: this.actor.user.id,
      revision: previous.revision + 1,
      expiresAt: this.at + this.policy.invitationMs,
    });
    return { account, prior: account };
  }

  /** Deactivates an active or pending account and revokes its sessions and outstanding proofs atomically. */
  async deactivate(id: number) {
    const prior = this.target(id);
    if (prior.status === AccountStatus.INACTIVE) throw new AuthorizationError("CONFLICT");
    if (prior.isSuperAdmin) {
      await requireRemainingSuperAdmin(this.directory, this.snapshot, id);
      throw new AuthorizationError("CONFLICT");
    }
    const account = {
      ...prior,
      status: AccountStatus.INACTIVE,
    };
    this.tx.saveAccount(account);
    await this.tx.authentication.revokeAccount(id);
    await this.tx.authentication.clearRecoveryAndChallenges(id);
    await this.invalidate(account);
    this.tx.setInvitation(id);
    return { account, prior };
  }

  /** Reactivates an eligible, previously active account without restoring old session bindings. */
  async reactivate(id: number) {
    const prior = this.target(id);
    if (
      prior.status !== AccountStatus.INACTIVE ||
      prior.verifiedMobileAt === undefined ||
      !(await this.tx.authentication.passwordHash(id))
    )
      throw new AuthorizationError("CONFLICT");
    const { type } = await currentProvisioningRoles(this.directory, this.snapshot, prior);
    if (type === AccountType.CUSTOMER) {
      if (prior.origin === "fixture") {
        if (
          !this.tx
            .customers()
            .some((customer) => customer.id === prior.customerId && customer.active)
        )
          throw new AuthorizationError("CONFLICT");
      } else {
        completeCustomerAssociation(this.tx, prior, false);
      }
    }
    const account = { ...prior, status: AccountStatus.ACTIVE };
    this.tx.saveAccount(account);
    return { account, prior };
  }

  /** Applies the UC-007 affected-account and current role grant ceiling to account management. */
  private target(id: number) {
    const account = this.snapshot.accounts.find((candidate) => candidate.id === id);
    if (!account) throw new AuthorizationError("NOT_FOUND");
    const delegation = new AuthorizationDelegation(this.actor, this.snapshot);
    delegation.requireAccount(id);
    for (const link of this.snapshot.userRoles) {
      if (link.userId !== id || link.revokedAt !== null) continue;
      const role = this.snapshot.roles.find(({ id: roleId }) => roleId === link.roleId);
      if (role && isSuperAdminNavigationRole(role.code)) continue;
      if (role?.code !== defaultCustomerRoleCode) delegation.requireRole(link.roleId, false);
    }
    return account;
  }

  /** Removes all provisioning proofs and current OTP challenges for the bound mobile. */
  private async invalidate(account: DirectoryAccount) {
    this.tx.clearGrants(account.id, account.mobile);
    await this.tx.authentication.clearMobileChallenges(account.mobile);
  }
}

/** Parses and dispatches only the write schema selected by trusted server code. */
function apply(changes: DirectoryChanges, action: ProvisioningAdminAction, body: unknown) {
  switch (action) {
    case "account.provisionStaff":
      return changes.provision(AccountType.STAFF, parse(action, body));
    case "account.provisionCustomer":
      return changes.provision(AccountType.CUSTOMER, parse(action, body));
    case "account.update":
      return changes.changeName(parse(action, body));
    case "account.deactivate":
      return changes.deactivate(parse(action, body).id);
    case "account.reactivate":
      return changes.reactivate(parse(action, body).id);
    case "account.renewInvitation":
      return changes.renew(parse(action, body).id);
    case "account.restorePendingActivation":
    case "account.authorizeAssistedActivation":
      throw new AuthorizationError("UNAVAILABLE");
  }
}

/** Returns validated fields or a generic input failure without retaining the untrusted body. */
function parse<Action extends ProvisioningAdminAction>(
  action: Action,
  body: unknown,
): ProvisioningAdminInput<Action> {
  const parsed = provisioningAdminSchemas[action].safeParse(body);
  if (!parsed.success) throw new AuthorizationError("INVALID_INPUT");
  if ("email" in parsed.data && parsed.data.email !== undefined)
    throw new AuthorizationError("UNAVAILABLE");
  return parsed.data as ProvisioningAdminInput<Action>;
}
