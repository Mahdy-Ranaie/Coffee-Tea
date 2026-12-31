import type {
  IProvisioningTransaction,
  AccountInvitation,
} from "@/application/interfaces/account-provisioning-repository";
import type { AuthorizationSnapshot } from "@/application/interfaces/authorization-repository";
import {
  AccountStatus,
  AccountType,
  defaultCustomerRoleCode,
  isSuperAdminNavigationRole,
  type DirectoryAccount,
} from "@/domain/entities/account";
import { normalizeAuthenticationMobile } from "@/application/validation/authentication";
import { AuthorizationDelegation } from "./authorization-delegation";
import type { AuthorizationDirectory } from "./authorization-directory";
import {
  AuthorizationError,
  requireAuthorizationAction,
  type AuthorizationService,
  type AuthorizationContext,
} from "./authorization-service";

/** Approved provisioning deadlines represented in milliseconds, independent of login sessions. */
export type ProvisioningPolicy = Readonly<{ verificationMs: number; invitationMs: number }>;

/** Finds a unique current account using the authentication mobile normalization rules. */
export function accountWithMobile(snapshot: AuthorizationSnapshot, mobile: string) {
  const matches = snapshot.accounts.filter(
    (account) => normalizeAuthenticationMobile(account.mobile) === mobile,
  );
  if (matches.length > 1) throw new AuthorizationError("UNAVAILABLE");
  return matches[0];
}

/** Rejects all existing accounts, including inactive and pending entries. */
export function requireNewMobile(snapshot: AuthorizationSnapshot, mobile: string) {
  if (accountWithMobile(snapshot, mobile)) throw new AuthorizationError("CONFLICT");
}

/** Resolves the fixed classification and its compatible active role IDs. */
export async function provisionableRoles(
  directory: AuthorizationDirectory,
  snapshot: AuthorizationSnapshot,
  type: AccountType,
  staffRoles?: readonly number[],
) {
  const accountTypeId = await directory.referenceId(type);
  if (!accountTypeId) throw new AuthorizationError("UNAVAILABLE");
  const configured =
    type === AccountType.STAFF
      ? staffRoles
      : snapshot.roles.filter(({ code }) => code === defaultCustomerRoleCode).map(({ id }) => id);
  if (
    !configured?.length ||
    new Set(configured).size !== configured.length ||
    configured.some(
      (roleId) =>
        !snapshot.roles.some(
          ({ id, isActive, accountTypeId: typeId, code }) =>
            id === roleId &&
            isActive &&
            typeId === accountTypeId &&
            !isSuperAdminNavigationRole(code),
        ),
    )
  )
    throw new AuthorizationError("INVALID_INPUT");
  return { accountTypeId, roleIds: configured };
}

/** Rechecks nonempty, current compatible role assignments for activation and reactivation. */
export async function currentProvisioningRoles(
  directory: AuthorizationDirectory,
  snapshot: AuthorizationSnapshot,
  account: DirectoryAccount,
) {
  const type = await directory.activeType(account.accountTypeId);
  if (!type) throw new AuthorizationError("CONFLICT");
  const current = snapshot.userRoles.filter(
    (link) => link.userId === account.id && link.revokedAt === null,
  );
  const roleIds = current
    .map(({ roleId }) => roleId)
    .filter(
      (roleId) =>
        !snapshot.roles.some(({ id, code }) => id === roleId && isSuperAdminNavigationRole(code)),
    );
  const required = await provisionableRoles(directory, snapshot, type, roleIds);
  if (
    roleIds.length === 0 ||
    required.roleIds.some((roleId) => !roleIds.includes(roleId)) ||
    roleIds.some(
      (roleId) =>
        !snapshot.roles.some(
          (role) =>
            role.id === roleId && role.isActive && role.accountTypeId === account.accountTypeId,
        ),
    )
  )
    throw new AuthorizationError("CONFLICT");
  return { type, roleIds };
}

/** Applies independent staff and customer provisioning grants and the existing delegated role ceiling. */
export function authorizeProvisioningRoles(
  actor: AuthorizationContext,
  snapshot: AuthorizationSnapshot,
  type: AccountType,
  roleIds: readonly number[],
) {
  requireAuthorizationAction(actor, "staff.enter");
  requireAuthorizationAction(
    actor,
    type === AccountType.STAFF ? "account.provisionStaff" : "account.provisionCustomer",
  );
  if (type === AccountType.CUSTOMER) {
    const fixedRole = snapshot.roles.find(({ code }) => code === defaultCustomerRoleCode);
    if (roleIds.length !== 1 || roleIds[0] !== fixedRole?.id)
      throw new AuthorizationError("FORBIDDEN");
    return;
  }
  const delegation = new AuthorizationDelegation(actor, snapshot);
  for (const roleId of roleIds) delegation.requireRole(roleId, false, true);
}

/** Revalidates the current authority of the staff actor on a pending invitation. */
export async function eligibleInvitation(
  authorization: AuthorizationService,
  directory: AuthorizationDirectory,
  tx: IProvisioningTransaction,
  account: DirectoryAccount,
  at: number,
): Promise<AccountInvitation | undefined> {
  const invitation = tx.invitation(account.id);
  if (
    account.status !== AccountStatus.PENDING_ACTIVATION ||
    !invitation ||
    invitation.expiresAt <= at
  )
    return undefined;
  const snapshot = tx.authorization.snapshot();
  const issuer = await authorization.resolveAccount(snapshot, invitation.issuedBy);
  const { type, roleIds } = await currentProvisioningRoles(directory, snapshot, account);
  authorizeProvisioningRoles(issuer, snapshot, type, roleIds);
  return invitation;
}
