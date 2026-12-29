"use client";

import Link from "next/link";
import type { AccountAdminRow, AccountFilters, AccountQuery } from "@/application/dto/provisioning";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { UserStatus } from "@/domain/entities/status";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import { fetchAccounts, provisioningGridKey } from "./client";
import { getProvisioningLabels } from "./messages";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Shows one bounded account page or a bounded, delegable staff role selector. */
export function AccountGrid({
  locale,
  selection,
}: {
  locale: Locale;
  selection?: { includes: (id: number) => boolean; toggle: (id: number) => void };
}) {
  const labels = getProvisioningLabels(locale);
  const gridLabels = getMessages(locale).grid;
  const initial: AccountQuery = {
    page: 1,
    pageSize: 10,
    filters: {},
    search: "",
    sortBy: "id",
    sortOrder: "asc",
  };
  return (
    <ServerDataGrid<AccountAdminRow, AccountQuery["sortBy"], AccountFilters>
      label={selection ? labels.staffRoles : labels.accounts}
      labels={{ ...gridLabels, searchSubmit: gridLabels.search }}
      locale={locale}
      rowKey={(row) => row.id}
      queryKey={[...provisioningGridKey, selection ? "roles" : "list"]}
      initialRequest={initial}
      fetchPage={(query, signal) => fetchAccounts(selection ? "roles" : "list", query, signal)}
      columns={[
        {
          key: "id",
          header: selection ? labels.roles : labels.id,
          sortBy: "id",
          cell: (row) => row.id,
        },
        {
          key: "label",
          header: labels.name,
          sortBy: "label",
          cell: (row) =>
            selection ? (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selection.includes(row.id)}
                  onChange={() => selection.toggle(row.id)}
                />
                {row.label}
              </label>
            ) : (
              <Link className="text-primary underline" href={"/staff/settings/accounts/" + row.id}>
                {row.label}
              </Link>
            ),
        },
        ...(selection
          ? []
          : [
              {
                key: "classification",
                header: labels.classification,
                sortBy: "classification" as const,
                cell: (row: AccountAdminRow) =>
                  row.classification === AccountType.STAFF ? labels.staff : labels.customer,
              },
              {
                key: "status",
                header: labels.status,
                sortBy: "status" as const,
                cell: (row: AccountAdminRow) => (
                  <span className="rounded bg-muted px-2 py-1">
                    {labels[UserStatus[row.status].localizationKey]}
                  </span>
                ),
              },
              {
                key: "roles",
                header: labels.roles,
                cell: (row: AccountAdminRow) => row.roles.join(", ") || "—",
              },
            ]),
      ]}
      filters={
        selection
          ? []
          : [
              {
                field: "status",
                label: labels.status,
                options: Object.values(AccountStatus).map((value) => ({
                  value,
                  label: labels[UserStatus[value].localizationKey],
                })),
              },
              {
                field: "classification",
                label: labels.classification,
                options: [
                  { value: AccountType.STAFF, label: labels.staff },
                  { value: AccountType.CUSTOMER, label: labels.customer },
                ],
              },
            ]
      }
    />
  );
}
