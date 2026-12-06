"use client";

import Link from "next/link";
import type { AuthorizationFilters } from "@/application/dto/authorization";
import type { AuthorizationMutation } from "@/application/validation/authorization";
import type { GridRowAction } from "@/components/data-grid/row-action-menu";
import type { ActionVariant } from "@/components/ui/button";
import type { Locale } from "@/lib/preferences";
import { AuthorizationGrid } from "./grid";
import { getAuthorizationLabels } from "./messages";

/** URL-addressable tabs for two independent assignment workflows. */
export type AssignmentTab = "permissions" | "accounts";

/** Opens a readable role selector or only the active selected-role grid. */
export function AssignmentTabs({
  locale,
  timeZone,
  filters,
  tab,
  canListRoles,
  can,
  createAction,
}: {
  locale: Locale;
  timeZone: string;
  filters: Partial<AuthorizationFilters>;
  tab: AssignmentTab;
  canListRoles: boolean;
  can: (action: AuthorizationMutation) => boolean;
  createAction: (
    action: AuthorizationMutation,
    body: unknown,
    label: string,
    variant: ActionVariant,
  ) => GridRowAction;
}) {
  const labels = getAuthorizationLabels(locale);
  const { role, permission } = filters;
  const accounts = tab === "accounts";
  const names = { permissions: labels.rolePermissions, accounts: labels.accountRoles };
  const href = (roleId: number | string, next: AssignmentTab) => {
    const query = new URLSearchParams({ role: String(roleId), tab: next });
    if (permission) query.set("permission", permission);
    return "/staff/settings/assignments?" + query;
  };
  if (!role) {
    return (
      <>
        <p>{canListRoles ? labels.chooseAssignmentRole : labels.roleForbidden}</p>
        {canListRoles && (
          <AuthorizationGrid
            locale={locale}
            timeZone={timeZone}
            view="roles"
            rowActions={(row) => [
              {
                id: "assignments",
                variant: "neutral",
                label: labels.rolePermissions,
                href: href(row.id, "permissions"),
              },
            ]}
          />
        )}
      </>
    );
  }
  return (
    <>
      <nav aria-label={labels.assignments} className="flex flex-wrap gap-2 border-b border-border">
        {(["permissions", "accounts"] as const).map((next) => (
          <Link
            key={next}
            href={href(role, next)}
            scroll={false}
            aria-current={tab === next ? "page" : undefined}
            className={
              tab === next
                ? "border-b-2 border-primary px-4 py-2 font-semibold"
                : "px-4 py-2 hover:underline"
            }
          >
            {names[next]}
          </Link>
        ))}
      </nav>
      <AuthorizationGrid
        key={tab}
        locale={locale}
        timeZone={timeZone}
        view={accounts ? "account-assignments" : "permission-assignments"}
        fixedRole={role}
        filters={!accounts && permission ? { permission } : undefined}
        rowActions={(row) => {
          const actions: GridRowAction[] = [];
          const target = accounts ? { userId: row.userId } : { permissionId: row.permissionId };
          if (row.canChangeAssignment) {
            const action = accounts
              ? row.assigned
                ? "assignment.userRoleRevoke"
                : "assignment.userRoleGrant"
              : row.assigned
                ? "assignment.rolePermissionRevoke"
                : "assignment.rolePermissionGrant";
            if (can(action))
              actions.push(
                createAction(
                  action,
                  { roleId: row.roleId, ...target },
                  row.assigned
                    ? labels.revoke
                    : accounts
                      ? labels.grantRole
                      : labels.grantPermission,
                  row.assigned ? "remove" : "positive",
                ),
              );
          }
          if (
            accounts &&
            row.isActive &&
            row.classification === "STAFF" &&
            can("account.superAdminUpdate")
          ) {
            actions.push(
              createAction(
                "account.superAdminUpdate",
                { userId: row.userId, value: !row.isSuperAdmin },
                row.isSuperAdmin ? labels.disableSuperAdmin : labels.enableSuperAdmin,
                row.isSuperAdmin ? "remove" : "positive",
              ),
            );
          }
          return actions;
        }}
      />
    </>
  );
}
