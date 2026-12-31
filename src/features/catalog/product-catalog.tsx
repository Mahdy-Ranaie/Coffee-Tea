"use client";

import { useRef, useState } from "react";
import type { CatalogCategory, CatalogFilters, CatalogQuery } from "@/application/dto/catalog";
import { productSorts, type ProductSort } from "@/application/dto/orders";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { orderFetch } from "@/features/orders/order-api";
import { getOrderMessages } from "@/features/orders/messages";
import {
  catalogPreferenceCookie,
  CatalogDensity,
  CatalogViewType,
  type CatalogPreferences,
} from "@/lib/catalog-preferences";
import { gridSearchParams } from "@/lib/data-grid-url";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import type { GridPage } from "@/types/data-grid";
import { CatalogControls } from "./catalog-controls";
import {
  CatalogAvailability,
  CatalogImage,
  CatalogPrice,
  CatalogProductName,
  CatalogViews,
  type AddCatalogItem,
  type CatalogRow,
} from "./catalog-views";
import { getCatalogMessages } from "./messages";

/** Audience-specific inputs. Only the editor can add variants or receive exact seller allocations. */
type CatalogMode =
  | { audience: "public"; customerId?: never; onAdd?: never }
  | { audience: "presentation"; customerId: number; onAdd?: never }
  | { audience: "selection"; customerId: number; onAdd: AddCatalogItem };

/** Labels categories with their ancestors while bounding traversal of malformed references. */
function categoryOptions(categories: readonly CatalogCategory[]) {
  const byCode = new Map(categories.map((category) => [category.code, category]));
  return categories.map((category) => {
    const labels = [category.label];
    const seen = new Set([category.code]);
    let parent = category.parent;
    while (parent && !seen.has(parent)) {
      const entry = byCode.get(parent);
      if (!entry) break;
      seen.add(parent);
      labels.unshift(entry.label);
      parent = entry.parent;
    }
    return { value: category.code, label: labels.join(" / ") };
  });
}

const densityClasses = {
  [CatalogDensity.Compact]: "px-2 py-2",
  [CatalogDensity.Comfortable]: "px-4 py-3",
  [CatalogDensity.Spacious]: "px-5 py-5",
};

/** Builds the grid columns for the selected display fields without altering the catalog query. */
function catalogColumns(
  locale: Locale,
  preferences: CatalogPreferences,
  audience: CatalogMode["audience"],
) {
  const labels = getCatalogMessages(locale);
  const { fields } = preferences;
  return [
    {
      key: "name",
      header: labels.name,
      sortBy: "name" as const,
      cell: (item: CatalogRow) => (
        <div className="min-w-36 space-y-2">
          <CatalogImage item={item} preferences={preferences} />
          <p>
            <strong className="block">
              <CatalogProductName item={item} browse={audience === "public"} />
            </strong>
            {item.variantName}
          </p>
        </div>
      ),
    },
    ...(fields.includes("sku")
      ? [
          {
            key: "sku",
            header: labels.sku,
            sortBy: "sku" as const,
            cell: (item: CatalogRow) => <bdi>{item.sku}</bdi>,
          },
        ]
      : []),
    ...(fields.includes("description")
      ? [
          {
            key: "description",
            header: labels.description,
            cell: (item: CatalogRow) => item.description,
          },
        ]
      : []),
    ...(fields.includes("category")
      ? [
          {
            key: "category",
            header: labels.category,
            sortBy: "category" as const,
            cell: (item: CatalogRow) => item.category,
          },
        ]
      : []),
    ...(fields.includes("price")
      ? [
          {
            key: "price",
            header: labels.price,
            sortBy: "price" as const,
            cell: (item: CatalogRow) => <CatalogPrice item={item} locale={locale} />,
          },
        ]
      : []),
    ...(fields.includes("availability")
      ? [
          {
            key: "stock",
            header: audience === "selection" ? labels.stock : labels.availability,
            sortBy: audience === "selection" ? ("stock" as const) : undefined,
            cell: (item: CatalogRow) => <CatalogAvailability item={item} locale={locale} />,
          },
        ]
      : []),
  ];
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Keeps the shared server query mounted as layouts or media preferences change. */
export function ProductCatalog({
  audience,
  customerId,
  onAdd,
  locale,
  categories,
  initialPreferences,
}: CatalogMode & {
  locale: Locale;
  categories: readonly CatalogCategory[];
  initialPreferences: CatalogPreferences;
}) {
  const [preferences, setPreferences] = useState(initialPreferences);
  const saved = useRef(initialPreferences);
  const labels = getCatalogMessages(locale);
  const grid = getMessages(locale).grid;
  const allowedSorts = productSorts.filter(
    (field) => field !== "stock" || audience === "selection",
  );

  /** Persists only the changed browser preferences while preserving the active server request. */
  function update(change: Partial<CatalogPreferences>) {
    const next = { ...saved.current, ...change };
    saved.current = next;
    setPreferences(next);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${catalogPreferenceCookie(audience)}=${encodeURIComponent(JSON.stringify(next))}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  }

  /** Fetches the current bounded page with the endpoint and context permitted by this audience. */
  function fetchPage(query: CatalogQuery, signal: AbortSignal) {
    const params = gridSearchParams(query);
    if (audience !== "public") {
      params.set("customerId", String(customerId));
      params.set("mode", audience);
    }
    return orderFetch<GridPage<CatalogRow>>(
      (audience === "public" ? "/api/v1/catalog?" : "/api/v1/staff/catalog?") + params,
      { signal },
    );
  }

  return (
    <div className="space-y-4" data-catalog-view={preferences.layout}>
      <CatalogControls labels={labels} preferences={preferences} update={update} />
      <ServerDataGrid<CatalogRow, ProductSort, CatalogFilters>
        label={labels.catalog}
        labels={{ ...grid, searchSubmit: grid.search }}
        locale={locale}
        queryKey={["product-catalog", audience, customerId]}
        initialRequest={{
          page: 1,
          pageSize: 10,
          search: "",
          filters: { categoryScope: "direct" },
          sortBy: initialPreferences.sortBy,
          sortOrder: initialPreferences.sortOrder,
        }}
        rowKey={(item) => item.id}
        rowActionSubject={(item) => item.sku}
        rowActions={
          onAdd
            ? (item) =>
                "allocatedMilli" in item
                  ? [
                      {
                        id: "add",
                        variant: "positive",
                        label: getOrderMessages(locale).add,
                        onSelect: () => onAdd(item),
                      },
                    ]
                  : []
            : undefined
        }
        fetchPage={fetchPage}
        searchDelay={300}
        cellClassName={densityClasses[preferences.density]}
        sorting={{
          fieldLabel: labels.sortBy,
          directionLabel: labels.sortOrder,
          ascending: labels.asc,
          descending: labels.desc,
          fields: allowedSorts.map((value) => ({ value, label: labels[value] })),
          onChange: (sortBy, sortOrder) => update({ sortBy, sortOrder }),
        }}
        filters={[
          { field: "category", label: labels.category, options: categoryOptions(categories) },
          {
            field: "categoryScope",
            label: labels.categoryScope,
            options: (["direct", "descendants"] as const).map((value) => ({
              value,
              label: labels[value],
            })),
          },
          { field: "variant", label: labels.variant, input: { maxLength: 80 } },
          {
            field: "availability",
            label: labels.availability,
            options: [
              { value: "available", label: labels.available },
              { value: "unavailable", label: labels.unavailable },
            ],
          },
          { field: "minPrice", label: labels.minPrice, input: { maxLength: 15 } },
          { field: "maxPrice", label: labels.maxPrice, input: { maxLength: 15 } },
        ]}
        renderRows={
          preferences.layout === CatalogViewType.DataGrid
            ? undefined
            : (rows) => (
                <CatalogViews
                  rows={rows}
                  browse={audience === "public"}
                  locale={locale}
                  preferences={preferences}
                  onAdd={onAdd}
                />
              )
        }
        columns={catalogColumns(locale, preferences, audience)}
      />
    </div>
  );
}
