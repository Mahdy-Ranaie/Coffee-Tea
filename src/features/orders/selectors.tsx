"use client";

import type {
  CustomerFilters,
  CustomerOption,
  CustomerQuery,
  CustomerSort,
  FilterChoice,
} from "@/application/dto/orders";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { Button } from "@/components/ui/button";
import { gridSearchParams } from "@/lib/data-grid-url";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import type { GridPage } from "@/types/data-grid";
import { rialFormat } from "./display";
import { getOrderMessages } from "./messages";
import { orderFetch, ordersApi } from "./order-api";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function CustomerSelector({
  locale,
  groups,
  onSelect,
}: {
  locale: Locale;
  groups: FilterChoice[];
  onSelect: (customer: CustomerOption) => void;
}) {
  const labels = getOrderMessages(locale);
  const gridLabels = getMessages(locale).grid;
  const fetchPage = (query: CustomerQuery, signal: AbortSignal) => {
    const params = gridSearchParams(query);
    params.set("kind", "customers");
    return orderFetch<GridPage<CustomerOption>>(ordersApi + "/options?" + params, { signal });
  };
  return (
    <ServerDataGrid<CustomerOption, CustomerSort, CustomerFilters>
      label={labels.selectCustomer}
      labels={{ ...gridLabels, searchSubmit: gridLabels.search }}
      locale={locale}
      queryKey={["order-customers"]}
      initialRequest={{
        page: 1,
        pageSize: 10,
        sortBy: "name",
        sortOrder: "asc",
        search: "",
        filters: {},
      }}
      rowKey={(item) => item.id}
      fetchPage={fetchPage}
      filters={[
        {
          field: "type",
          label: labels.customerType,
          options: [
            { value: "individual", label: labels.individual },
            { value: "business", label: labels.business },
          ],
        },
        { field: "group", label: labels.group, options: groups },
      ]}
      columns={[
        { key: "code", header: labels.customerCode, sortBy: "code", cell: (item) => item.code },
        { key: "name", header: labels.customer, sortBy: "name", cell: (item) => item.name },
        {
          key: "type",
          header: labels.customerType,
          sortBy: "type",
          cell: (item) => labels[item.type],
        },
        { key: "group", header: labels.group, sortBy: "group", cell: (item) => item.group },
        {
          key: "debt",
          header: labels.debt,
          sortBy: "debt",
          cell: (item) => (
            <span>
              {rialFormat(item.debt, locale)} {labels.rial}
              {item.creditWarning && (
                <strong className="block text-destructive">{labels.credit}</strong>
              )}
            </span>
          ),
        },
        {
          key: "offer",
          header: labels.customerOffer,
          cell: (item) => (item.offerBps ? item.offerBps / 100 + "%" : "—"),
        },
        {
          key: "select",
          header: labels.select,
          cell: (item) => (
            <Button
              variant="outline"
              aria-label={labels.select + " " + item.code}
              onClick={() => onSelect(item)}
            >
              {labels.select}
            </Button>
          ),
        },
      ]}
    />
  );
}
