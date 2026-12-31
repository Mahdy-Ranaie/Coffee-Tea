"use client";

import type { ComponentProps } from "react";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { getMessages } from "@/lib/messages";
import type { GridFilters, GridRequest } from "@/types/data-grid";
import { useCatalogPreview, type CatalogPreviewView } from "./catalog-preview-provider";

type PreviewGridProps<Row> = ComponentProps<typeof ServerDataGrid<Row, string, GridFilters>>;
/** Allowlisted filter descriptor for a catalog preview DataGrid. */
export type CatalogGridFilter = PreviewGridProps<{ id: number }>["filters"][number];
type Request = GridRequest<string, GridFilters>;

/** Serializes common paging and sorting fields for the preview query boundary. */
export function wireCatalogGrid({ page, pageSize, search, sortOrder }: Request) {
  return { page: String(page), pageSize: String(pageSize), search, sortOrder };
}
/** Reuses the bounded grid and preserves the last request within the selected data source. */
export function CatalogGrid<Row extends { id: number }>({
  view,
  selected,
  initialSort,
  ...props
}: Omit<
  PreviewGridProps<Row>,
  "label" | "labels" | "locale" | "rowKey" | "queryKey" | "initialRequest"
> & { view: CatalogPreviewView; selected?: string; initialSort: string }) {
  const { labels, locale, gridState, selections, mode } = useCatalogPreview();
  const context = view + "/" + (selected ?? "");
  return (
    <ServerDataGrid
      {...props}
      label={view === "units" ? labels.unitManagement : labels[view]}
      labels={getMessages(locale).grid}
      locale={locale}
      rowKey={(row) => row.id}
      queryKey={[
        mode === "preview" ? "catalog-preview" : "catalog-management",
        view,
        selected ?? "all",
      ]}
      initialRequest={
        gridState.get(context) ?? {
          page: 1,
          pageSize: 10,
          filters: {},
          sortBy: initialSort,
          sortOrder: "asc",
          search: "",
        }
      }
      fetchPage={(request, signal) => {
        if (!signal.aborted) {
          gridState.set(context, request);
          if (view === "products") selections.set("productCategory", selected ?? "");
        }
        return props.fetchPage(request, signal);
      }}
    />
  );
}
