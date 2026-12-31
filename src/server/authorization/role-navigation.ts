import "server-only";

import { UserStatus } from "@/domain/entities/status";

import { getCustomerScope } from "@/application/services/account-access";
import type { AuthorizationContext } from "@/application/services/authorization-service";
import type { NavigationArea } from "@/application/services/navigation-catalog";
import {
  resolveRoleNavigation,
  type NavigationCandidate,
} from "@/application/services/role-navigation";
import { AccountType, superAdminNavigationRoleCode } from "@/domain/entities/account";
import { getIsolatedRuntimeSql } from "@/server/composition/isolated-sql-server";

/** Enables the verified persisted projection only during the approved primary cutover. */
export function roleNavigationEnabled(): boolean {
  if (process.env.PRODUCT_FLOW_ROLE_NAVIGATION_ENABLED !== "true") return false;
  if (process.env.PRODUCT_FLOW_DB_TARGET !== "ProductFlow_Dev")
    throw new Error("Persisted navigation requires the approved primary database.");
  return true;
}

/**
 * Reads only the verified account's role-derived navigation from the existing runtime pool.
 * The server passes current authorization. Call only once the NAV draft and catalog are deployed.
 */
export async function readRoleNavigation(actor: AuthorizationContext, area: NavigationArea) {
  if (
    !actor.user.isActive ||
    (area === "staff"
      ? actor.user.accountType !== AccountType.STAFF || !actor.actions.has("staff.enter")
      : getCustomerScope(actor.user) === null || !actor.actions.has("customer.dashboard"))
  )
    return [];

  const client = await getIsolatedRuntimeSql();
  const candidates = await client.$queryRaw<NavigationCandidate[]>`
    SELECT DISTINCT m.id,m.code,m.area,m.kind,m.parent_id AS parentId,m.action,
        m.route_key AS routeKey,m.sort_order AS sortOrder
    FROM guarded.NavigationMenuCandidates m
    WHERE m.area=${area} AND (
        m.kind=N'GROUP' OR EXISTS (
            SELECT 1 FROM dbo.user_roles ur
            JOIN dbo.users u ON u.id=ur.user_id AND u.id=${actor.user.id}
            WHERE ur.revoked_at IS NULL AND ur.role_id=m.role_id
              AND u.status=${UserStatus.ACTIVE.code} AND u.account_type_id=m.role_type_id
              AND (m.role_code<>${superAdminNavigationRoleCode} OR u.is_super_admin=1)
        )
    );
  `;
  return resolveRoleNavigation(candidates, area, actor.actions);
}
