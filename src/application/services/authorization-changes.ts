import type {
  AuthorizationSnapshot,
  IAuthorizationTransaction,
} from "@/application/interfaces/authorization-repository";
import type { AuthorizationAuditState, Permission } from "@/domain/entities/authorization";
import { AccountStatus, AccountType, defaultCustomerRoleCode } from "@/domain/entities/account";
import type { AuthorizationMutationInput } from "@/application/validation/authorization";
import { normalizeBusinessText } from "@/lib/business-text.mjs";
import { authorizationActions } from "./authorization-actions";
import { AuthorizationDelegation } from "./authorization-delegation";
import type { AuthorizationDirectory } from "./authorization-directory";
import {
  AuthorizationError,
  requireRemainingSuperAdmin,
  type AuthorizationContext,
} from "./authorization-service";

/** Bounded audit projection returned by a successful sensitive change. */
export type AuthorizationChange = {
  resourceId: number;
  before?: AuthorizationAuditState;
  after: AuthorizationAuditState;
};

/** Finds one record within the current transaction view or declares a safe missing-resource error. */
function byId<T extends { id: number }>(records: readonly T[], id: number) {
  const record = records.find((item) => item.id === id);
  if (!record) throw new AuthorizationError("NOT_FOUND");
  return record;
}

/** Allocates a stable numeric identity without recycling inactive or revoked records. */
function nextId(records: readonly { id: number }[]) {
  return records.reduce((max, { id }) => Math.max(max, id), 0) + 1;
}

/** Treats immutable identity codes case-insensitively for uniqueness. */
function requireNewCode(records: readonly { code: string }[], code: string) {
  const key = normalizeBusinessText(code);
  if (records.some((item) => normalizeBusinessText(item.code) === key))
    throw new AuthorizationError("CONFLICT");
}

/** Keeps the permission audit shape independent of read-only classification and title metadata. */
function permissionAuditState({
  id,
  code,
  label,
  description,
  isActive,
}: Permission): AuthorizationAuditState {
  return { id, code, label, description, isActive };
}

/** Defines administration changes against one authorized transaction. */
export class AuthorizationChanges {
  private readonly snapshot: AuthorizationSnapshot;
  private readonly delegation: AuthorizationDelegation;

  constructor(
    private readonly tx: IAuthorizationTransaction,
    actor: AuthorizationContext,
    private readonly directory: AuthorizationDirectory,
    private readonly at: string,
  ) {
    this.snapshot = tx.snapshot();
    this.delegation = new AuthorizationDelegation(actor, this.snapshot);
  }

  /** Creates an empty role after validating its code and active account classification. */
  async createRole(input: AuthorizationMutationInput<"role.create">): Promise<AuthorizationChange> {
    requireNewCode(this.snapshot.roles, input.code);
    if (!(await this.directory.activeType(input.accountTypeId)))
      throw new AuthorizationError("INVALID_INPUT");
    const { code, label, description, accountTypeId } = input;
    const role = {
      code,
      label,
      description,
      accountTypeId,
      id: nextId(this.snapshot.roles),
      isActive: true,
    };
    this.tx.saveRole(role);
    return { resourceId: role.id, after: role };
  }

  /** Updates only display metadata or deactivates the role, preserving its references. */
  changeRole(
    input:
      AuthorizationMutationInput<"role.update"> | AuthorizationMutationInput<"role.deactivate">,
  ): AuthorizationChange {
    const role = byId(this.snapshot.roles, input.id);
    this.delegation.requireRole(role.id, true);
    if (!("label" in input) && role.code === defaultCustomerRoleCode)
      throw new AuthorizationError("CONFLICT");
    const after =
      "label" in input
        ? { ...role, label: input.label, description: input.description }
        : { ...role, isActive: false };
    if (after.isActive === false && role.isActive === false && !("label" in input))
      throw new AuthorizationError("CONFLICT");
    this.tx.saveRole(after);
    return { resourceId: role.id, before: { ...role }, after: { ...after } };
  }

  /** Creates an unmapped permission definition with immutable identity. */
  createPermission(input: AuthorizationMutationInput<"permission.create">): AuthorizationChange {
    requireNewCode(this.snapshot.permissions, input.code);
    const permission = { ...input, id: nextId(this.snapshot.permissions), isActive: true };
    this.tx.savePermission(permission);
    return { resourceId: permission.id, after: permission };
  }

  /** Updates permission metadata or deactivates an unreferenced definition with grant safeguards. */
  changePermission(
    input:
      | AuthorizationMutationInput<"permission.update">
      | AuthorizationMutationInput<"permission.deactivate">,
  ): AuthorizationChange {
    const permission = byId(this.snapshot.permissions, input.id);
    const updating = "label" in input;
    this.delegation.requirePermissions([permission.code]);
    if (!updating) {
      if (
        !permission.isActive ||
        this.snapshot.actions.some(({ permissionId }) => permissionId === input.id)
      )
        throw new AuthorizationError("CONFLICT");
      for (const link of this.snapshot.rolePermissions) {
        if (link.permissionId === permission.id && link.revokedAt === null)
          this.delegation.requireRole(link.roleId, true);
      }
    }
    const after = updating ? { ...permission, ...input } : { ...permission, isActive: false };
    this.tx.savePermission(after);
    return {
      resourceId: permission.id,
      before: permissionAuditState(permission),
      after: permissionAuditState(after),
    };
  }

  /** Applies a unique compatible assignment or revokes its current occurrence. */
  async userRole(
    { userId, roleId }: AuthorizationMutationInput<"assignment.userRoleGrant">,
    grant: boolean,
  ): Promise<AuthorizationChange> {
    const account = byId(this.snapshot.accounts, userId);
    const role = byId(this.snapshot.roles, roleId);
    this.delegation.requireAccount(userId);
    this.delegation.requireRole(roleId, false, grant);
    if (
      grant &&
      (account.status !== AccountStatus.ACTIVE ||
        !role.isActive ||
        account.accountTypeId !== role.accountTypeId ||
        !(await this.directory.classify(this.snapshot)).some(({ id }) => id === userId) ||
        !(await this.directory.activeType(role.accountTypeId)))
    )
      throw new AuthorizationError("INVALID_INPUT");
    const before = this.snapshot.userRoles.find(
      (link) => link.userId === userId && link.roleId === roleId,
    );
    if (grant ? before?.revokedAt === null : before?.revokedAt !== null)
      throw new AuthorizationError("CONFLICT");
    const after = {
      id: before?.id ?? nextId(this.snapshot.userRoles),
      userId,
      roleId,
      assignedAt: grant ? this.at : (before?.assignedAt ?? this.at),
      revokedAt: grant ? null : this.at,
    };
    this.tx.saveUserRole(after);
    return { resourceId: after.id, before, after };
  }

  /** Applies or revokes a role grant after checking every affected account's delegated boundary. */
  async rolePermission(
    { roleId, permissionId }: AuthorizationMutationInput<"assignment.rolePermissionGrant">,
    grant: boolean,
  ): Promise<AuthorizationChange> {
    const role = byId(this.snapshot.roles, roleId);
    const permission = byId(this.snapshot.permissions, permissionId);
    this.delegation.requirePermissions([permission.code], grant);
    this.delegation.requireRole(roleId, true);
    if (grant) {
      const type = await this.directory.activeType(role.accountTypeId);
      const registered = Object.values(authorizationActions).filter(
        ([code]) => code === permission.code,
      );
      if (
        !role.isActive ||
        !permission.isActive ||
        !type ||
        (registered.length > 0 && !registered.some(([, classification]) => classification === type))
      )
        throw new AuthorizationError("INVALID_INPUT");
    }
    const before = this.snapshot.rolePermissions.find(
      (link) => link.roleId === roleId && link.permissionId === permissionId,
    );
    if (grant ? before?.revokedAt === null : before?.revokedAt !== null)
      throw new AuthorizationError("CONFLICT");
    const after = {
      id: before?.id ?? nextId(this.snapshot.rolePermissions),
      roleId,
      permissionId,
      assignedAt: grant ? this.at : (before?.assignedAt ?? this.at),
      revokedAt: grant ? null : this.at,
    };
    this.tx.saveRolePermission(after);
    return { resourceId: after.id, before, after };
  }

  /** Changes the protected flag only for active staff and preserves an active Super Admin atomically. */
  async superAdmin({
    userId,
    value,
  }: AuthorizationMutationInput<"account.superAdminUpdate">): Promise<AuthorizationChange> {
    const account = byId(this.snapshot.accounts, userId);
    const classified = await this.directory.classify(this.snapshot);
    if (
      !classified.some(({ id, accountType }) => id === userId && accountType === AccountType.STAFF)
    )
      throw new AuthorizationError("INVALID_INPUT");
    if (account.isSuperAdmin === value) throw new AuthorizationError("CONFLICT");
    if (!value) await requireRemainingSuperAdmin(this.directory, this.snapshot, userId);
    this.tx.saveSuperAdmin(userId, value);
    return {
      resourceId: userId,
      before: { isSuperAdmin: account.isSuperAdmin },
      after: { isSuperAdmin: value },
    };
  }
}
