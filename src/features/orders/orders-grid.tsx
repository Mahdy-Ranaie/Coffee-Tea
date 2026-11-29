"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  OrderFilterOptions,
  OrderFilters,
  OrderQuery,
  OrderRow,
  OrderScope,
  OrderSort,
} from "@/application/dto/orders";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { orderStatuses, type OrderStatus } from "@/domain/entities/order";
import { gridSearchParams } from "@/lib/data-grid-url";
import { createJalaliDateFormatter } from "@/lib/dates";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import type { GridPage } from "@/types/data-grid";
import { rialFormat } from "./display";
import { getOrderMessages } from "./messages";
import { orderFetch, orderListKey, ordersApi } from "./order-api";

type Props = {
  scope: OrderScope;
  locale: Locale;
  timeZone: string;
  initialStatus?: OrderStatus;
  options?: OrderFilterOptions;
  refreshInterval?: number;
};

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function OrdersGrid({
  scope,
  locale,
  timeZone,
  initialStatus,
  options,
  refreshInterval,
}: Props) {
  const labels = getOrderMessages(locale);
  const date = createJalaliDateFormatter(locale, timeZone);
  const [hidden, setHidden] = useState<string[]>([]);
  const columns = [
    {
      key: "number",
      header: labels.orderNumber,
      sortBy: "number",
      cell: (row: OrderRow) => (
        <Link
          href={"/staff/orders/" + row.id}
          className="font-semibold text-primary underline underline-offset-4"
        >
          {row.number}
        </Link>
      ),
    },
    {
      key: "customer",
      header: labels.customer,
      sortBy: "customer",
      cell: (row: OrderRow) => (
        <span>
          {row.customer.name}
          <span className="block text-muted-foreground">{row.customer.code}</span>
        </span>
      ),
    },
    ...(scope === "admin"
      ? [
          {
            key: "seller",
            header: labels.seller,
            sortBy: "seller" as const,
            cell: (row: OrderRow) => row.creatorName,
          },
        ]
      : []),
    {
      key: "status",
      header: labels.status,
      sortBy: "status",
      cell: (row: OrderRow) => (
        <span className="whitespace-nowrap rounded-md bg-muted px-2 py-1">
          {labels[row.status]}
        </span>
      ),
    },
    {
      key: "total",
      header: labels.total,
      sortBy: "total",
      cell: (row: OrderRow) => rialFormat(row.total, locale) + " " + labels.rial,
    },
    {
      key: "createdAt",
      header: labels.created,
      sortBy: "createdAt",
      cell: (row: OrderRow) => date.format(new Date(row.createdAt)),
    },
    {
      key: "updatedAt",
      header: labels.updated,
      sortBy: "updatedAt",
      cell: (row: OrderRow) => date.format(new Date(row.updatedAt)),
    },
    {
      key: "accepted",
      header: labels.acceptance,
      cell: (row: OrderRow) => (row.accepted ? labels.accepted : labels.awaiting),
    },
  ] satisfies {
    key: string;
    header: string;
    sortBy?: OrderSort;
    cell: (row: OrderRow) => React.ReactNode;
  }[];

  function fetchPage(query: OrderQuery, signal: AbortSignal) {
    const params = gridSearchParams(query);
    params.set("scope", scope);
    return orderFetch<GridPage<OrderRow>>(ordersApi + "?" + params, { signal });
  }

  return (
    <div className="space-y-4">
      <details className="rounded-md border border-border bg-card px-4 py-2 text-sm">
        <summary className="cursor-pointer font-semibold">{labels.columns}</summary>
        <div className="mt-2 flex flex-wrap gap-4">
          {columns.slice(1).map((column) => (
            <label key={column.key} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={!hidden.includes(column.key)}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setHidden((current) =>
                    checked
                      ? current.filter((key) => key !== column.key)
                      : [...current, column.key],
                  );
                }}
              />
              {column.header}
            </label>
          ))}
        </div>
      </details>
      <ServerDataGrid<OrderRow, OrderSort, OrderFilters>
        label={scope === "admin" ? labels.adminOrders : labels.myOrders}
        labels={{ ...getMessages(locale).grid, searchSubmit: getMessages(locale).grid.search }}
        locale={locale}
        queryKey={[...orderListKey, scope]}
        rowKey={(row) => row.id}
        columns={columns.filter((column) => !hidden.includes(column.key))}
        initialRequest={{
          page: 1,
          pageSize: 10,
          search: "",
          sortBy: "createdAt",
          sortOrder: "desc",
          filters: { status: initialStatus },
        }}
        refetchInterval={refreshInterval}
        fetchPage={fetchPage}
        filters={[
          {
            field: "status",
            label: labels.status,
            options: orderStatuses.map((value) => ({ value, label: labels[value] })),
          },
          ...(options
            ? [
                { field: "seller" as const, label: labels.seller, options: options.sellers },
                { field: "customer" as const, label: labels.customer, options: options.customers },
              ]
            : []),
          {
            field: "from",
            label: labels.fromDate,
            input: { placeholder: "1405/08/07", maxLength: 10 },
          },
          {
            field: "to",
            label: labels.toDate,
            input: { placeholder: "1405/08/30", maxLength: 10 },
          },
        ]}
      />
    </div>
  );
}
