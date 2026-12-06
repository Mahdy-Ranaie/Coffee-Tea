import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type {
  AuthorizationQuery,
  AuthorizationRow,
  AuthorizationView,
  SelectedRoleDetails,
  ScopedAssignmentView,
} from "@/application/dto/authorization";
import type { IAccountTypeRepository } from "@/application/interfaces/account-type-repository";
import type {
  AuthorizationSnapshot,
  IAuthorizationReader,
} from "@/application/interfaces/authorization-repository";
import { AccountStatus, type AccountType } from "@/domain/entities/account";
import type { GridPage } from "@/types/data-grid";
import {
  authorizationActions,
  isAuthorizationAction,
  type AuthorizationAction,
} from "./authorization-actions";
import {
  AuthorizationError,
  requireAuthorizationAction,
  type AuthorizationService,
} from "./authorization-service";
import type { Locale } from "@/lib/preferences";
import { assignmentRows } from "./assignment-rows";

/** Maps an independent administration read endpoint to an executable protected action. */
export const authorizationViews: Readonly<Record<AuthorizationView, AuthorizationAction>> = {
  roles: "role.list",
  permissions: "permission.list",
  accounts: "assignment.accountList",
  "user-roles": "assignment.list",
  "role-permissions": "assignment.rolePermissionList",
  actions: "action.list",
  audit: "audit.list",
};

/** Shared server-grid adapter for projected administrative rows. */
export type AuthorizationGrid = (
  rows: readonly AuthorizationRow[],
  query: AuthorizationQuery,
) => Promise<GridPage<AuthorizationRow>>;

/** Applies the selected grid query in the transaction that supplies the authorization snapshot. */
export type AuthorizationPageReader = (
  view: AuthorizationView,
  query: AuthorizationQuery,
  authorize: (snapshot: AuthorizationSnapshot) => Promise<void>,
  projectRows: (snapshot: AuthorizationSnapshot) => Promise<AuthorizationRow[]>,
  assignedOnly?: boolean,
) => Promise<GridPage<AuthorizationRow>>;

/** Resolves safe read projections with independent permission checks on one current snapshot. */
export class AuthorizationQueries {
  constructor(
    private readonly reader: IAuthorizationReader,
    private readonly types: IAccountTypeRepository,
    private readonly authorization: AuthorizationService,
    private readonly grid: AuthorizationGrid,
    private readonly pageReader?: AuthorizationPageReader,
  ) {}

  /**
   * Checks current access before projecting, filtering, sorting or counting records.
   * @throws AuthorizationError for an unauthorized identity or inconsistent dependencies.
   */
  async list(
    identity: AuthenticatedIdentity | null,
    view: AuthorizationView,
    query: AuthorizationQuery,
    assignedOnly = false,
  ) {
    if (!identity) throw new AuthorizationError("UNAUTHENTICATED");
    const authorize = async (snapshot: AuthorizationSnapshot) => {
      const context = await this.authorization.resolve(identity, snapshot);
      requireAuthorizationAction(context, "staff.enter");
      requireAuthorizationAction(context, authorizationViews[view]);
    };
    const projectRows = async (snapshot: AuthorizationSnapshot) => {
      const refs = await this.types.list();
      const types = new Map(refs.map(({ id, code }) => [id, code]));
      return project(view, snapshot, types);
    };
    if (this.pageReader) return this.pageReader(view, query, authorize, projectRows, assignedOnly);
    const snapshot = await this.reader.read();
    await authorize(snapshot);
    const rows = await projectRows(snapshot);
    return this.grid(
      assignedOnly ? rows.filter(({ revokedAt }) => revokedAt === null) : rows,
      query,
    );
  }

  /**
   * Reads one exact role and only the assignment counts the current identity may see.
   * @throws AuthorizationError when role access is denied or the selected role is missing.
   */
  async roleDetails(identity: AuthenticatedIdentity, roleId: string): Promise<SelectedRoleDetails> {
    const query: AuthorizationQuery = {
      page: 1,
      pageSize: 10,
      sortBy: "id",
      sortOrder: "asc",
      search: "",
      filters: { role: roleId },
    };
    const {
      items: [role],
    } = await this.list(identity, "roles", query);
    if (!role) throw new AuthorizationError("NOT_FOUND");
    const count = async (view: "user-roles" | "role-permissions") => {
      try {
        return (await this.list(identity, view, query, true)).total;
      } catch (error) {
        if (error instanceof AuthorizationError && error.code === "FORBIDDEN") return null;
        throw error;
      }
    };
    const [accountCount, permissionCount] = await Promise.all([
      count("user-roles"),
      count("role-permissions"),
    ]);
    return { role, permissionCount, accountCount };
  }

  /**
   * Pages the active tab's safe projection for one exact role. The existing guarded mutations
   * independently recheck permissions and record audit at execution.
   */
  async scopedAssignments(
    identity: AuthenticatedIdentity | null,
    view: ScopedAssignmentView,
    query: AuthorizationQuery,
    locale?: Locale,
  ) {
    if (!identity) throw new AuthorizationError("UNAUTHENTICATED");
    const roleId = query.filters.role;
    if (!roleId || Number(roleId) > 2_147_483_647) throw new AuthorizationError("INVALID_INPUT");
    const permissions = view === "permission-assignments";
    const snapshot = await this.reader.read(permissions ? locale : undefined);
    const actor = await this.authorization.resolve(identity, snapshot);
    requireAuthorizationAction(actor, "staff.enter");
    requireAuthorizationAction(
      actor,
      permissions ? "assignment.rolePermissionList" : "assignment.accountList",
    );
    const role = snapshot.roles.find(({ id }) => String(id) === roleId);
    if (!role) throw new AuthorizationError("NOT_FOUND");
    const refs = await this.types.list();
    const type = refs.find(
      ({ id, isActive, isSystem }) => id === role.accountTypeId && isActive && isSystem,
    )?.code;
    if (!type) throw new AuthorizationError("UNAVAILABLE");
    return this.grid(assignmentRows(view, snapshot, actor, role, type, locale), query);
  }
}

/** Projects one authorization view without exposing account mobile numbers or credential data. */
function project(
  view: AuthorizationView,
  snapshot: AuthorizationSnapshot,
  types: ReadonlyMap<number, AccountType>,
): AuthorizationRow[] {
  const { accounts, permissions, roles, userRoles, rolePermissions, actions, audit } = snapshot;
  const roleById = new Map(roles.map((role) => [role.id, role]));
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const permissionById = new Map(permissions.map((permission) => [permission.id, permission]));
  switch (view) {
    case "roles":
      return roles.map((role) => ({
        ...role,
        roleId: role.id,
        classification: types.get(role.accountTypeId),
      }));
    case "permissions":
      return permissions.map((permission) => ({ ...permission }));
    case "accounts":
      return accounts.map(({ id, name, status, accountTypeId, isSuperAdmin }) => ({
        id,
        code: String(id),
        label: name,
        isActive: status === AccountStatus.ACTIVE,
        classification: types.get(accountTypeId),
        isSuperAdmin,
      }));
    case "user-roles":
      return userRoles.flatMap(({ id, userId, roleId, revokedAt, assignedAt: at }) => {
        const account = accountById.get(userId);
        const role = roleById.get(roleId);
        if (!account || !role) return [];
        return [
          {
            id,
            userId,
            roleId,
            revokedAt,
            at,
            code: role.code,
            label: account.name,
            classification: types.get(account.accountTypeId),
            isActive:
              revokedAt === null && role.isActive && account.status === AccountStatus.ACTIVE,
          },
        ];
      });
    case "role-permissions":
      return rolePermissions.flatMap(({ id, roleId, permissionId, revokedAt, assignedAt: at }) => {
        const role = roleById.get(roleId);
        const permission = permissionById.get(permissionId);
        if (!role || !permission) return [];
        return [
          {
            id,
            roleId,
            permissionId,
            revokedAt,
            at,
            code: permission.code,
            label: role.label,
            classification: types.get(role.accountTypeId),
            isActive: revokedAt === null && role.isActive && permission.isActive,
          },
        ];
      });
    case "actions":
      return actions.map(({ code, permissionId, isActive }) => ({
        id: code,
        code,
        permissionId,
        label: permissionById.get(permissionId)?.code ?? "",
        classification: isAuthorizationAction(code) ? authorizationActions[code][1] : undefined,
        isActive: isActive && permissionById.get(permissionId)?.isActive === true,
      }));
    case "audit":
      return audit.map(({ action, outcome, ...event }) => ({
        ...event,
        code: action,
        label: outcome,
        isActive: outcome === "applied",
      }));
  }
}
