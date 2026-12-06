"use client";

import type {
  AuthorizationFilters,
  AuthorizationQuery,
  AuthorizationRow,
  AuthorizationGridView,
} from "@/application/dto/authorization";
import type { GridRowAction } from "@/components/data-grid/row-action-menu";
import {
  assignmentModules,
  assignmentPermissionTypes,
} from "@/application/validation/authorization";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { localizedTitleKeys } from "@/lib/localized-title";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import { authorizationQueryKey, fetchAuthorizationPage } from "./client";
import { assignmentModuleLabels, assignmentTypeLabels, getAuthorizationLabels } from "./messages";

const viewLabels = {
  roles: "roles",
  permissions: "permissions",
  accounts: "accounts",
  "user-roles": "userRoles",
  "role-permissions": "rolePermissions",
  "permission-assignments": "rolePermissions",
  "account-assignments": "accountRoles",
  actions: "actions",
  audit: "audit",
} as const;

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Displays one independently authorized, server-filtered settings grid. */
export function AuthorizationGrid({
  view,
  locale,
  timeZone,
  filters,
  rowActions,
  fixedRole,
}: {
  view: AuthorizationGridView;
  locale: Locale;
  timeZone: string;
  filters?: Partial<AuthorizationFilters>;
  rowActions?: (row: AuthorizationRow) => readonly GridRowAction[];
  fixedRole?: string;
}) {
  const labels = getAuthorizationLabels(locale);
  const gridLabels = getMessages(locale).grid;
  const title = labels[viewLabels[view]];
  const audit = view === "audit";
  const assignments = view === "user-roles" || view === "role-permissions";
  const scoped = view === "permission-assignments" || view === "account-assignments";
  const permissionTab = view === "permission-assignments";
  const permissionDirectory = view === "permissions" || permissionTab;
  const date = new Intl.DateTimeFormat(locale, {
    calendar: "persian",
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  });
  const columns = [
    ...(view === "actions"
      ? []
      : [
          {
            key: "id",
            header: labels.id,
            sortBy: "id" as const,
            cell: (row: AuthorizationRow) => row.id,
          },
        ]),
    {
      key: "code",
      header: labels.code,
      sortBy: "code" as const,
      cell: (row: AuthorizationRow) => <bdi>{row.code}</bdi>,
    },
    ...(!audit
      ? [
          {
            key: "label",
            header: view === "actions" ? labels.permissions : labels.label,
            sortBy: "label" as const,
            cell: (row: AuthorizationRow) => (
              <div>
                <bdi>{row.displayLabel ?? row.label}</bdi>
                {row.description && <p className="text-muted-foreground">{row.description}</p>}
              </div>
            ),
          },
        ]
      : []),
    ...(view === "roles"
      ? localizedTitleKeys.map((key) => ({
          key,
          header: labels[key],
          cell: (row: AuthorizationRow) => (
            <bdi lang={key === "titleFa" ? "fa" : "en"} dir={key === "titleFa" ? "rtl" : "ltr"}>
              {row.roleTitles?.[key] || "—"}
            </bdi>
          ),
        }))
      : []),
    ...(!audit && !permissionDirectory
      ? [
          {
            key: "classification",
            header: labels.classification,
            sortBy: "classification" as const,
            cell: ({ classification, classificationTitle }: AuthorizationRow) =>
              classificationTitle ??
              (classification === "STAFF"
                ? labels.staff
                : classification === "CUSTOMER"
                  ? labels.customer
                  : "—"),
          },
        ]
      : []),
    {
      key: "status",
      header: labels.status,
      sortBy: "status" as const,
      cell: (row: AuthorizationRow) => (
        <span className="whitespace-nowrap rounded bg-muted px-2 py-1">
          {audit
            ? row.isActive
              ? labels.applied
              : labels.rejected
            : row.isActive
              ? labels.active
              : labels.inactive}
        </span>
      ),
    },
    ...(permissionTab
      ? [
          {
            key: "module",
            header: labels.module,
            cell: (row: AuthorizationRow) =>
              assignmentModuleLabels(locale, row.permissionModule ?? "other"),
          },
          {
            key: "permission-type",
            header: labels.permissionType,
            cell: (row: AuthorizationRow) =>
              assignmentTypeLabels(locale, row.permissionType ?? "unclassified"),
          },
        ]
      : []),
    ...(assignments || scoped
      ? [
          {
            key: "assignment-state",
            header: labels.assignmentState,
            cell: (row: AuthorizationRow) =>
              scoped
                ? row.assigned
                  ? labels.assigned
                  : labels.unassigned
                : row.revokedAt === null
                  ? labels.assigned
                  : labels.revoked,
          },
        ]
      : []),
    ...(view === "accounts" || view === "account-assignments"
      ? [
          {
            key: "superAdmin",
            header: labels.superAdmin,
            cell: (row: AuthorizationRow) => (row.isSuperAdmin ? labels.active : "—"),
          },
        ]
      : []),
    ...(view === "user-roles"
      ? [
          {
            key: "userId",
            header: labels.userId,
            cell: (row: AuthorizationRow) => row.userId,
          },
        ]
      : []),
    ...(view === "user-roles" || view === "role-permissions"
      ? [
          {
            key: "roleId",
            header: labels.roleId,
            cell: (row: AuthorizationRow) => row.roleId,
          },
        ]
      : []),
    ...(view === "role-permissions"
      ? [
          {
            key: "permissionId",
            header: labels.permissionId,
            cell: (row: AuthorizationRow) => row.permissionId,
          },
        ]
      : []),
    ...(audit
      ? [
          {
            key: "at",
            header: labels.time,
            cell: (row: AuthorizationRow) => (row.at ? date.format(new Date(row.at)) : "—"),
          },
          {
            key: "actor",
            header: labels.actor,
            cell: (row: AuthorizationRow) => row.actorId ?? labels.system,
          },
          {
            key: "resource",
            header: labels.resource,
            cell: (row: AuthorizationRow) => row.resourceId ?? "—",
          },
          {
            key: "details",
            header: labels.details,
            cell: (row: AuthorizationRow) => (
              <details>
                <summary className="cursor-pointer">{labels.details}</summary>
                {row.reason && (
                  <p>
                    {labels.reason} <bdi>{row.reason}</bdi>
                  </p>
                )}
                {row.before && (
                  <p>
                    {labels.before} <bdi>{JSON.stringify(row.before)}</bdi>
                  </p>
                )}
                {row.after && (
                  <p>
                    {labels.after} <bdi>{JSON.stringify(row.after)}</bdi>
                  </p>
                )}
              </details>
            ),
          },
        ]
      : []),
  ];
  const initialRequest: AuthorizationQuery = {
    page: 1,
    pageSize: 10,
    search: "",
    filters: { ...filters, ...(fixedRole ? { role: fixedRole } : {}) },
    sortBy: audit ? "id" : "code",
    sortOrder: audit ? "desc" : "asc",
  };
  return (
    <ServerDataGrid<AuthorizationRow, AuthorizationQuery["sortBy"], AuthorizationFilters>
      label={title}
      labels={{
        ...gridLabels,
        ...(scoped ? { any: labels.all } : {}),
        searchSubmit: gridLabels.search,
      }}
      locale={locale}
      columns={columns}
      filters={[
        ...(scoped
          ? [
              {
                field: "assignment" as const,
                label: labels.assignmentState,
                options: [
                  { value: "assigned" as const, label: labels.assigned },
                  { value: "unassigned" as const, label: labels.unassigned },
                ],
              },
            ]
          : []),
        ...(permissionTab
          ? [
              {
                field: "module" as const,
                label: labels.module,
                options: assignmentModules.map((value) => ({
                  value,
                  label: assignmentModuleLabels(locale, value),
                })),
              },
              {
                field: "permissionType" as const,
                label: labels.permissionType,
                options: assignmentPermissionTypes.map((value) => ({
                  value,
                  label: assignmentTypeLabels(locale, value),
                })),
              },
            ]
          : []),
        {
          field: "status",
          label: labels.status,
          options: [
            { value: "active", label: audit ? labels.applied : labels.active },
            { value: "inactive", label: audit ? labels.rejected : labels.inactive },
          ],
        },
        ...(!audit && !permissionDirectory
          ? [
              {
                field: "classification" as const,
                label: labels.classification,
                options: [
                  { value: "STAFF" as const, label: labels.staff },
                  { value: "CUSTOMER" as const, label: labels.customer },
                ],
              },
            ]
          : []),
        ...(assignments && !fixedRole
          ? [
              {
                field: "role" as const,
                label: labels.roleId,
                input: { maxLength: 15 },
              },
            ]
          : []),
        ...(view === "role-permissions" || permissionTab
          ? [
              {
                field: "permission" as const,
                label: labels.permissionId,
                input: { maxLength: 15 },
              },
            ]
          : []),
      ]}
      rowKey={(row) => row.id}
      rowActions={rowActions}
      rowActionSubject={(row) => row.code}
      queryKey={[...authorizationQueryKey, view, fixedRole]}
      initialRequest={initialRequest}
      fetchPage={(query, signal) => fetchAuthorizationPage(view, query, signal)}
    />
  );
}
