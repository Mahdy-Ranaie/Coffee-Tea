"use client";

import Link from "next/link";
import type {
  CustomerOrderQuery,
  CustomerOrderRow,
} from "@/application/interfaces/customer-dashboard-repository";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { orderStatuses } from "@/domain/entities/order";
import { gridSearchParams } from "@/lib/data-grid-url";
import { createJalaliDateFormatter } from "@/lib/dates";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import { rialFormat } from "./display";
import { getOrderMessages } from "./messages";
import { orderFetch } from "./order-api";
import { StaffQueryProvider as OrderQueryProvider } from "./staff-query-provider";

/** Uses the shared grid with customer-safe fields and server-owned scope. */
export function CustomerOrdersGrid({ locale, timeZone }: { locale: Locale; timeZone: string }) {
  const messages = getMessages(locale);
  const labels = getOrderMessages(locale);
  const date = createJalaliDateFormatter(locale, timeZone);
  return (
    <OrderQueryProvider>
      <ServerDataGrid<
        CustomerOrderRow,
        CustomerOrderQuery["sortBy"],
        { status: CustomerOrderRow["status"] }
      >
        label={messages.recentCustomerOrders}
        labels={{ ...messages.grid, searchSubmit: messages.grid.search }}
        locale={locale}
        queryKey={["customer-orders"]}
        rowKey={(row) => row.id}
        initialRequest={{
          page: 1,
          pageSize: 10,
          search: "",
          filters: {},
          sortBy: "createdAt",
          sortOrder: "desc",
        }}
        fetchPage={(query, signal) =>
          orderFetch("/api/v1/customer/orders?" + gridSearchParams(query), { signal })
        }
        filters={[
          {
            field: "status",
            label: labels.status,
            options: orderStatuses
              .filter((status) => status !== "DRAFT")
              .map((status) => ({ value: status, label: labels[status] })),
          },
        ]}
        columns={[
          {
            key: "number",
            header: labels.orderNumber,
            sortBy: "number",
            cell: (row) => (
              <Link className="text-primary underline" href={`/customer/orders/${row.id}`}>
                <bdi>{row.number}</bdi>
              </Link>
            ),
          },
          {
            key: "createdAt",
            header: labels.created,
            sortBy: "createdAt",
            cell: (row) => date.format(new Date(row.createdAt)),
          },
          {
            key: "status",
            header: labels.status,
            sortBy: "status",
            cell: (row) => labels[row.status],
          },
          {
            key: "total",
            header: labels.total,
            sortBy: "total",
            cell: (row) => (
              <>
                <bdi>{rialFormat(row.total, locale)}</bdi> {labels.rial}
              </>
            ),
          },
        ]}
      />
    </OrderQueryProvider>
  );
}
