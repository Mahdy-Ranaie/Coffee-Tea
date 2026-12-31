import type { AuthorizationRow, ScopedAssignmentView } from "@/application/dto/authorization";
import type { AuthorizationSnapshot } from "@/application/interfaces/authorization-repository";
import { AccountStatus, type AccountType } from "@/domain/entities/account";
import type { ManagedRole } from "@/domain/entities/authorization";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import type { Locale } from "@/lib/preferences";
import { authorizationActions } from "./authorization-actions";
import { AuthorizationDelegation } from "./authorization-delegation";
import { isAuthorizationError, type AuthorizationContext } from "./authorization-service";

/** Maps permission code prefixes to the established assignment filter modules. */
export const assignmentModulesByPrefix: Readonly<Record<string, string>> = {
  accounts: "accounts",
  actions: "rbac",
  assignments: "rbac",
  permissions: "rbac",
  roles: "rbac",
  authorization: "audit",
  catalog: "catalog",
  customer: "customer",
  dashboard: "staff",
  staff: "staff",
  orders: "orders",
};

/** Evaluates permission visibility before a collection reader selects and counts candidates. */
export function visibleAssignmentPermissions(
  snapshot: AuthorizationSnapshot,
  actor: AuthorizationContext,
  role: ManagedRole,
  type: AccountType,
) {
  const delegation = new AuthorizationDelegation(actor, snapshot);
  const assigned = new Set(
    snapshot.rolePermissions
      .filter((link) => link.roleId === role.id && link.revokedAt === null)
      .map(({ permissionId }) => permissionId),
  );
  const mayOffer =
    (actor.actions.has("assignment.rolePermissionGrant") || actor.actions.has("permission.list")) &&
    allowed(() => delegation.requireRole(role.id, true));
  return snapshot.permissions
    .filter(({ id, code, isActive }) => {
      if (assigned.has(id)) return true;
      if (!mayOffer || !isActive) return false;
      const bindings = Object.values(authorizationActions).filter(([grant]) => grant === code);
      return (
        (!bindings.length || bindings.some(([, classification]) => classification === type)) &&
        allowed(() => delegation.requirePermissions([code], true))
      );
    })
    .map(({ id }) => id);
}

/** Evaluates display eligibility with the same delegation checks used by assignment writes. */
function allowed(check: () => void) {
  try {
    check();
    return true;
  } catch (error) {
    if (isAuthorizationError(error) && error.code === "FORBIDDEN") return false;
    throw error;
  }
}

/** Projects the selected role's assignment state without exposing credential or contact data. */
export function assignmentRows(
  view: ScopedAssignmentView,
  snapshot: AuthorizationSnapshot,
  actor: AuthorizationContext,
  role: ManagedRole,
  type: AccountType | undefined,
  locale?: Locale,
  ids?: ReadonlySet<number>,
): AuthorizationRow[] {
  const delegation = new AuthorizationDelegation(actor, snapshot);
  if (view === "account-assignments") {
    const assigned = new Set(
      snapshot.userRoles
        .filter((link) => link.roleId === role.id && link.revokedAt === null)
        .map(({ userId }) => userId),
    );
    const canGrant =
      actor.actions.has("assignment.userRoleGrant") &&
      role.isActive &&
      !!type &&
      allowed(() => delegation.requireRole(role.id, false, true));
    const canRevoke =
      actor.actions.has("assignment.userRoleRevoke") &&
      allowed(() => delegation.requireRole(role.id, false));
    return snapshot.accounts
      .filter(
        (account) => account.accountTypeId === role.accountTypeId && (!ids || ids.has(account.id)),
      )
      .map(({ id, name, status, isSuperAdmin }) => {
        const linked = assigned.has(id);
        const isActive = status === AccountStatus.ACTIVE;
        return {
          id,
          code: String(id),
          label: name,
          isActive,
          classification: type,
          roleId: role.id,
          userId: id,
          isSuperAdmin,
          assigned: linked,
          canChangeAssignment:
            (linked ? canRevoke : canGrant && isActive) &&
            allowed(() => delegation.requireAccount(id)),
        };
      });
  }
  const assigned = new Set(
    snapshot.rolePermissions
      .filter((link) => link.roleId === role.id && link.revokedAt === null)
      .map(({ permissionId }) => permissionId),
  );
  const canAffectRole = allowed(() => delegation.requireRole(role.id, true));
  return snapshot.permissions.flatMap(
    ({ id, code, label, description, isActive, typeCode, titles }) => {
      if (ids && !ids.has(id)) return [];
      const linked = assigned.has(id);
      const bindings = Object.values(authorizationActions).filter(([grant]) => grant === code);
      const prefix = code.split(".")[0];
      const compatible =
        !!type &&
        (!bindings.length || bindings.some(([, classification]) => classification === type));
      const inScope = allowed(() => delegation.requirePermissions([code], !linked));
      if (
        !linked &&
        (!isActive ||
          !compatible ||
          !inScope ||
          !canAffectRole ||
          !(
            actor.actions.has("assignment.rolePermissionGrant") ||
            actor.actions.has("permission.list")
          ))
      )
        return [];
      return [
        {
          id,
          code,
          label,
          description,
          isActive,
          roleId: role.id,
          permissionId: id,
          assigned: linked,
          permissionModule: Object.hasOwn(assignmentModulesByPrefix, prefix)
            ? assignmentModulesByPrefix[prefix]
            : "other",
          permissionType: typeCode ?? "unclassified",
          permissionTitles: titles,
          displayLabel: locale && titles ? resolveLocalizedTitle(locale, titles, label) : undefined,
          canChangeAssignment:
            inScope &&
            canAffectRole &&
            (linked
              ? actor.actions.has("assignment.rolePermissionRevoke")
              : role.isActive && actor.actions.has("assignment.rolePermissionGrant")),
        },
      ];
    },
  );
}
