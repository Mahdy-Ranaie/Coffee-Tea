import type { DirectoryAccount } from "@/domain/entities/account";
import type { Locale } from "@/lib/preferences";
import type {
  ActionMapping,
  AuthorizationAudit,
  ManagedRole,
  Permission,
  RolePermission,
  UserRole,
} from "@/domain/entities/authorization";
import type { IUnitOfWork } from "./unit-of-work";

/** Consistent authorization directory, grant graph, action bindings and audit read snapshot. */
export type AuthorizationSnapshot = Readonly<{
  accounts: readonly DirectoryAccount[];
  roles: readonly ManagedRole[];
  permissions: readonly Permission[];
  userRoles: readonly UserRole[];
  rolePermissions: readonly RolePermission[];
  actions: readonly ActionMapping[];
  audit: readonly AuthorizationAudit[];
}>;

/** Read port for a detached, internally consistent authorization snapshot. */
export interface IAuthorizationReader {
  /** Loads a consistent snapshot, with optional migrated titles and audit data. */
  read(permissionTitleLocale?: Locale, includeAudit?: boolean): Promise<AuthorizationSnapshot>;
}

/** Transaction-bound mutation port for authorization relations and protected audit. */
export interface IAuthorizationTransaction {
  /** Returns the current transaction view, including earlier writes in this transaction. */
  snapshot(): AuthorizationSnapshot;
  /** Inserts or updates one role while retaining its stable ID and code. */
  saveRole(role: ManagedRole): void;
  /** Inserts or updates one permission while retaining its stable ID and code. */
  savePermission(permission: Permission): void;
  /** Upserts the unique user-role relationship with its current lifecycle state. */
  saveUserRole(assignment: UserRole): void;
  /** Upserts the unique role-permission relationship with its current lifecycle state. */
  saveRolePermission(assignment: RolePermission): void;
  /** Updates the protected flag on an existing account after application invariant checks. */
  saveSuperAdmin(userId: number, value: boolean): void;
  /** Appends an event to the same transaction as the associated administrative mutation. */
  appendAudit(event: Omit<AuthorizationAudit, "id">): void;
}

/** Atomic authorization write boundary shared by roles, grants, account flags and audit. */
export type IAuthorizationUnitOfWork = IUnitOfWork<IAuthorizationTransaction>;
