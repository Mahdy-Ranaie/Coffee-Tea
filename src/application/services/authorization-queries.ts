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
import { assignmentRows, visibleAssignmentPermissions } from "./assignment-rows";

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
  projectRows: (
    snapshot: AuthorizationSnapshot,
    ids: ReadonlySet<number | string>,
  ) => Promise<AuthorizationRow[]>,
  assignedOnly?: boolean,
) => Promise<GridPage<AuthorizationRow>>;

/** Counts and pages authorized role-scoped candidates before projecting row actions. */
export type ScopedAssignmentPageReader = (
  view: ScopedAssignmentView,
  query: AuthorizationQuery,
  locale: Locale | undefined,
  prepare: (snapshot: AuthorizationSnapshot) => Promise<{
    accountTypeId: number;
    classification: AccountType;
    permissionIds?: number[];
    /** Projects only selected IDs with the current delegation rules. */
    project(ids: ReadonlySet<number>): AuthorizationRow[];
  }>,
) => Promise<GridPage<AuthorizationRow>>;

/** Resolves safe read projections with independent permission checks on one current snapshot. */
export class AuthorizationQueries {
  constructor(
    private readonly reader: IAuthorizationReader,
    private readonly types: IAccountTypeRepository,
    private readonly authorization: AuthorizationService,
    private readonly grid: AuthorizationGrid,
    private readonly pageReader?: AuthorizationPageReader,
    /** SQL adapter that pages the authorized candidates within one read transaction. */
    private readonly assignmentPageReader?: ScopedAssignmentPageReader,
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
    const projectRows = async (
      snapshot: AuthorizationSnapshot,
      ids?: ReadonlySet<number | string>,
    ) => {
      const refs = await this.types.list();
      const types = new Map(refs.map(({ id, code }) => [id, code]));
      return project(view, snapshot, types, ids);
    };
    if (this.pageReader) return this.pageReader(view, query, authorize, projectRows, assignedOnly);
    const snapshot = await this.reader.read(undefined, view === "audit");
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
    const prepare = async (snapshot: AuthorizationSnapshot) => {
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
      return {
        accountTypeId: role.accountTypeId,
        classification: type,
        permissionIds:
          permissions && this.assignmentPageReader
            ? visibleAssignmentPermissions(snapshot, actor, role, type)
            : undefined,
        project: (ids?: ReadonlySet<number>) =>
          assignmentRows(view, snapshot, actor, role, type, locale, ids),
      };
    };
    if (this.assignmentPageReader) return this.assignmentPageReader(view, query, locale, prepare);
    const snapshot = await this.reader.read(permissions ? locale : undefined, false);
    return this.grid((await prepare(snapshot)).project(), query);
  }
}

/** Projects one authorization view without exposing account mobile numbers or credential data. */
function project(
  view: AuthorizationView,
  snapshot: AuthorizationSnapshot,
  types: ReadonlyMap<number, AccountType>,
  ids?: ReadonlySet<number | string>,
): AuthorizationRow[] {
  const { accounts, permissions, roles, userRoles, rolePermissions, actions, audit } = snapshot;
  const selected = <Row>(rows: readonly Row[], key: (row: Row) => number | string) =>
    ids ? rows.filter((row) => ids.has(key(row))) : rows;
  const roleById = new Map(roles.map((role) => [role.id, role]));
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const permissionById = new Map(permissions.map((permission) => [permission.id, permission]));
  switch (view) {
    case "roles":
      return selected(roles, ({ id }) => id).map((role) => ({
        ...role,
        roleId: role.id,
        classification: types.get(role.accountTypeId),
      }));
    case "permissions":
      return selected(permissions, ({ id }) => id).map((permission) => ({ ...permission }));
    case "accounts":
      return selected(accounts, ({ id }) => id).map(
        ({ id, name, status, accountTypeId, isSuperAdmin }) => ({
          id,
          code: String(id),
          label: name,
          isActive: status === AccountStatus.ACTIVE,
          classification: types.get(accountTypeId),
          isSuperAdmin,
        }),
      );
    case "user-roles":
      return selected(userRoles, ({ id }) => id).flatMap(
        ({ id, userId, roleId, revokedAt, assignedAt: at }) => {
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
        },
      );
    case "role-permissions":
      return selected(rolePermissions, ({ id }) => id).flatMap(
        ({ id, roleId, permissionId, revokedAt, assignedAt: at }) => {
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
        },
      );
    case "actions":
      return selected(actions, ({ code }) => code).map(({ code, permissionId, isActive }) => ({
        id: code,
        code,
        permissionId,
        label: permissionById.get(permissionId)?.code ?? "",
        classification: isAuthorizationAction(code) ? authorizationActions[code][1] : undefined,
        isActive: isActive && permissionById.get(permissionId)?.isActive === true,
      }));
    case "audit":
      return selected(audit, ({ id }) => id).map(({ action, outcome, ...event }) => ({
        ...event,
        code: action,
        label: outcome,
        isActive: outcome === "applied",
      }));
  }
}
