"use client";

import type { ReactNode } from "react";
import type {
  AuthorizationFilters,
  AuthorizationQuery,
  AuthorizationRow,
  AuthorizationView,
} from "@/application/dto/authorization";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import { authorizationQueryKey, fetchAuthorizationPage } from "./client";
import { getAuthorizationLabels } from "./messages";

const viewLabels = {
  roles: "roles",
  permissions: "permissions",
  accounts: "accounts",
  "user-roles": "userRoles",
  "role-permissions": "rolePermissions",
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
  controls,
}: {
  view: AuthorizationView;
  locale: Locale;
  timeZone: string;
  filters?: Partial<AuthorizationFilters>;
  controls?: (row: AuthorizationRow) => ReactNode;
}) {
  const labels = getAuthorizationLabels(locale);
  const gridLabels = getMessages(locale).grid;
  const title = labels[viewLabels[view]];
  const audit = view === "audit";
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
                {row.label}
                {row.description && <p className="text-muted-foreground">{row.description}</p>}
              </div>
            ),
          },
        ]
      : []),
    ...(!audit && view !== "permissions"
      ? [
          {
            key: "classification",
            header: labels.classification,
            sortBy: "classification" as const,
            cell: ({ classification }: AuthorizationRow) =>
              classification === "STAFF"
                ? labels.staff
                : classification === "CUSTOMER"
                  ? labels.customer
                  : "—",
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
    ...(view === "accounts"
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
    ...(controls ? [{ key: "controls", header: labels.controls, cell: controls }] : []),
  ];
  const initialRequest: AuthorizationQuery = {
    page: 1,
    pageSize: 10,
    search: "",
    filters: filters ?? {},
    sortBy: audit ? "id" : "code",
    sortOrder: audit ? "desc" : "asc",
  };
  return (
    <ServerDataGrid<AuthorizationRow, AuthorizationQuery["sortBy"], AuthorizationFilters>
      label={title}
      labels={{ ...gridLabels, searchSubmit: gridLabels.search }}
      locale={locale}
      columns={columns}
      filters={[
        {
          field: "status",
          label: labels.status,
          options: [
            { value: "active", label: audit ? labels.applied : labels.active },
            { value: "inactive", label: audit ? labels.rejected : labels.inactive },
          ],
        },
        ...(!audit && view !== "permissions"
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
        ...(view === "user-roles" || view === "role-permissions"
          ? [
              {
                field: "role" as const,
                label: labels.roleId,
                input: { maxLength: 15 },
              },
            ]
          : []),
        ...(view === "role-permissions"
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
      queryKey={[...authorizationQueryKey, view]}
      initialRequest={initialRequest}
      fetchPage={(query, signal) => fetchAuthorizationPage(view, query, signal)}
    />
  );
}
