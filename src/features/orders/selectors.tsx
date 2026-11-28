"use client";

import Image from "next/image";
import type {
  CustomerFilters,
  CustomerOption,
  CustomerQuery,
  CustomerSort,
  FilterChoice,
  ProductFilters,
  ProductOption,
  ProductQuery,
  ProductSort,
} from "@/application/dto/orders";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { Button } from "@/components/ui/button";
import { gridSearchParams } from "@/lib/data-grid-url";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import type { GridPage } from "@/types/data-grid";
import { displayQuantity, rialFormat } from "./display";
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

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function ProductSelector({
  locale,
  customerId,
  categories,
  onAdd,
}: {
  locale: Locale;
  customerId: number;
  categories: FilterChoice[];
  onAdd: (product: ProductOption) => void;
}) {
  const labels = getOrderMessages(locale);
  const gridLabels = getMessages(locale).grid;
  const fetchPage = (query: ProductQuery, signal: AbortSignal) => {
    const params = gridSearchParams(query);
    params.set("kind", "products");
    params.set("customerId", String(customerId));
    return orderFetch<GridPage<ProductOption>>(ordersApi + "/options?" + params, { signal });
  };
  return (
    <ServerDataGrid<ProductOption, ProductSort, ProductFilters>
      label={labels.selectProducts}
      labels={{ ...gridLabels, searchSubmit: gridLabels.search }}
      locale={locale}
      queryKey={["order-products", customerId]}
      initialRequest={{
        page: 1,
        pageSize: 10,
        sortBy: "name",
        sortOrder: "asc",
        search: "",
        filters: {},
      }}
      rowKey={(product) => product.id}
      fetchPage={fetchPage}
      filters={[{ field: "category", label: labels.category, options: categories }]}
      columns={[
        {
          key: "name",
          header: labels.product,
          sortBy: "name",
          cell: (item) => (
            <div className="flex min-w-36 items-center gap-3">
              {item.thumbnail && (
                <Image
                  src={item.thumbnail}
                  alt=""
                  width={48}
                  height={48}
                  className="size-12 rounded-md object-cover"
                />
              )}
              <span>
                <span className="block font-semibold">{item.name}</span>
                {item.variantName}
              </span>
            </div>
          ),
        },
        { key: "sku", header: labels.sku, sortBy: "sku", cell: (item) => <bdi>{item.sku}</bdi> },
        {
          key: "category",
          header: labels.category,
          sortBy: "category",
          cell: (item) => item.category,
        },
        {
          key: "price",
          header: labels.price,
          sortBy: "price",
          cell: (item) => (
            <span>
              {rialFormat(item.units[0].price, locale)} {labels.rial}
              <span className="block text-muted-foreground">{item.units[0].label}</span>
            </span>
          ),
        },
        {
          key: "stock",
          header: labels.available,
          sortBy: "stock",
          cell: (item) => (
            <span className={item.allocatedMilli === "0" ? "text-destructive" : undefined}>
              {displayQuantity(item.allocatedMilli, locale)} {item.baseUnit}
            </span>
          ),
        },
        {
          key: "add",
          header: labels.add,
          cell: (item) => (
            <Button
              variant="outline"
              aria-label={labels.add + " " + item.sku}
              onClick={() => onAdd(item)}
            >
              {labels.add}
            </Button>
          ),
        },
      ]}
    />
  );
}
