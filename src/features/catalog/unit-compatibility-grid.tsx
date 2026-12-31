"use client";

import type { UnitCompatibilityRow } from "@/application/dto/unit-compatibility";
import { unitCompatibilitySorts } from "@/application/validation/unit-compatibility";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { getMessages } from "@/lib/messages";
import { catalogManagementApi } from "./catalog-management-api";
import { wireCatalogGrid } from "./catalog-preview-grid";
import { useCatalogPreview } from "./catalog-preview-provider";

/** Displays the approved directed relationship collection without editing controls. */
export function UnitCompatibilityGrid() {
  const { labels, locale } = useCatalogPreview();
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{labels.unitCompatibility}</h2>
      <ServerDataGrid<
        UnitCompatibilityRow,
        (typeof unitCompatibilitySorts)[number],
        {
          baseUnitId: string;
          sellingUnitId: string;
        }
      >
        label={labels.unitCompatibility}
        labels={getMessages(locale).grid}
        locale={locale}
        queryKey={["catalog-management", "unit-compatibilities"]}
        rowKey={(row) => row.baseUnitId + ":" + row.sellingUnitId}
        initialRequest={{
          page: 1,
          pageSize: 10,
          filters: {},
          sortBy: "base",
          sortOrder: "asc",
          search: "",
        }}
        filters={[
          { field: "baseUnitId", label: labels.baseUnitId, input: { maxLength: 10 } },
          { field: "sellingUnitId", label: labels.sellingUnitId, input: { maxLength: 10 } },
        ]}
        columns={[
          {
            key: "base",
            header: labels.baseUnit,
            sortBy: "base",
            cell: (row) => (
              <>
                <bdi>{row.baseLabel}</bdi> (<bdi>{row.baseCode}</bdi>)
              </>
            ),
          },
          {
            key: "selling",
            header: labels.unit,
            sortBy: "selling",
            cell: (row) => (
              <>
                <bdi>{row.sellingLabel}</bdi> (<bdi>{row.sellingCode}</bdi>)
              </>
            ),
          },
        ]}
        fetchPage={async (request, signal) => {
          const result = await catalogManagementApi.unitCompatibilities(
            {
              ...wireCatalogGrid(request),
              sortBy: request.sortBy,
              baseUnitId: request.filters.baseUnitId || undefined,
              sellingUnitId: request.filters.sellingUnitId || undefined,
            },
            signal,
          );
          if (!result.ok) throw new Error(result.code);
          return result.data;
        }}
      />
    </section>
  );
}
