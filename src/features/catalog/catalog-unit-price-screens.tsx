"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { catalogManagementApi } from "./catalog-management-api";
import type {
  CatalogManagementDisplayRows,
  ProductPriceRow,
  UnitRow,
} from "@/application/dto/catalog-management";
import { productPriceSorts, unitSorts } from "@/application/validation/catalog-management";
import { Button } from "@/components/ui/button";
import { getMessages } from "@/lib/messages";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import { CatalogGrid, wireCatalogGrid } from "./catalog-preview-grid";
import { PreviewLookup, PriceOperations, UnitOperations } from "./catalog-preview-forms";
import { useCatalogPreview } from "./catalog-preview-provider";
import { PricePreviewForm, UnitPreviewForm } from "./catalog-unit-price-forms";

/** Displays bounded Unit reads and approved fixture or guarded live mutations. */
export function UnitManagementPreview() {
  const { labels, locale, fixtures, reads, unitWrites } = useCatalogPreview();
  const [editor, setEditor] = useState<
    UnitRow | "create" | { liveId: number; remove: boolean; opening: number }
  >();
  const opening = useRef(0);
  const liveEditor = editor && editor !== "create" && "liveId" in editor ? editor : undefined;
  const detail = useQuery({
    queryKey: ["catalog-management", "unit-edit", liveEditor?.liveId, liveEditor?.opening],
    enabled: !!liveEditor,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => {
      if (!liveEditor) throw new Error("Missing selected unit");
      return catalogManagementApi.detail("units", liveEditor.liveId, signal);
    },
  });
  const row = liveEditor
    ? detail.data?.ok
      ? detail.data.data
      : undefined
    : editor && editor !== "create" && "revision" in editor
      ? editor
      : undefined;
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{labels.unitManagement}</h1>
      {(fixtures || unitWrites.includes("createUnit")) && (
        <Button variant="positive" onClick={() => setEditor("create")}>
          {labels.create}
        </Button>
      )}
      <UnitOperations>
        {(submit) => (
          <>
            {liveEditor && !row && (
              <div role="status" className="space-y-2">
                <p>
                  {detail.isPending
                    ? getMessages(locale).grid.loading
                    : detail.data?.ok === false && detail.data.code === "missing"
                      ? labels.missing
                      : labels.failed}
                </p>
                <Button variant="neutral" onClick={() => setEditor(undefined)}>
                  {labels.cancel}
                </Button>
              </div>
            )}
            {editor &&
              (editor === "create" || row) &&
              (liveEditor?.remove && row && "expectedState" in row ? (
                <div className="space-y-2">
                  <p>
                    <bdi>{row.code}</bdi> — <bdi>{row.label}</bdi>
                  </p>
                  <Button
                    variant="remove"
                    onClick={() =>
                      submit(
                        "removeUnit",
                        { id: row.id, expectedState: row.expectedState },
                        {
                          label: labels.remove,
                          detail: row.code,
                          variant: "remove",
                          affected: ["units"],
                          after: () => setEditor(undefined),
                        },
                      )
                    }
                  >
                    {labels.remove}
                  </Button>
                  <Button variant="neutral" onClick={() => setEditor(undefined)}>
                    {labels.cancel}
                  </Button>
                </div>
              ) : (
                <UnitPreviewForm
                  key={editor === "create" ? editor : row?.id}
                  row={row}
                  submit={submit}
                  close={() => setEditor(undefined)}
                />
              ))}
            <CatalogGrid<CatalogManagementDisplayRows["units"]>
              view="units"
              initialSort="label"
              filters={[
                {
                  field: "maxDecimals",
                  label: labels.maxDecimals,
                  options: ["0", "1", "2", "3"].map((value) => ({ value, label: value })),
                },
              ]}
              rowActionSubject={(row) => row.code}
              columns={[
                {
                  key: "code",
                  header: labels.code,
                  sortBy: "code",
                  cell: (row) => <bdi>{row.code}</bdi>,
                },
                {
                  key: "label",
                  header: labels.label,
                  sortBy: "label",
                  cell: (row) => <bdi>{resolveLocalizedTitle(locale, row, row.label)}</bdi>,
                },
                {
                  key: "fa",
                  header: labels.titleFa,
                  cell: (row) => <bdi lang="fa">{row.titleFa ?? "—"}</bdi>,
                },
                {
                  key: "en",
                  header: labels.titleEn,
                  cell: (row) => <bdi lang="en">{row.titleEn ?? "—"}</bdi>,
                },
                {
                  key: "precision",
                  header: labels.maxDecimals,
                  sortBy: "maxDecimals",
                  cell: (row) => row.maxDecimals,
                },
              ]}
              rowActions={(row) => [
                ...(fixtures || unitWrites.includes("editUnit")
                  ? [
                      {
                        id: "edit",
                        label: labels.edit,
                        variant: "update" as const,
                        onSelect: () =>
                          setEditor(
                            "revision" in row && fixtures
                              ? row
                              : { liveId: row.id, remove: false, opening: ++opening.current },
                          ),
                      },
                    ]
                  : []),
                ...(fixtures || unitWrites.includes("removeUnit")
                  ? [
                      {
                        id: "remove",
                        label: labels.remove,
                        variant: "remove" as const,
                        onSelect: () => {
                          if ("revision" in row && fixtures)
                            submit(
                              "removeUnit",
                              { id: row.id, expectedRevision: row.revision },
                              {
                                label: labels.remove,
                                detail: row.code,
                                variant: "remove",
                                affected: ["units"],
                              },
                            );
                          else
                            setEditor({ liveId: row.id, remove: true, opening: ++opening.current });
                        },
                      },
                    ]
                  : []),
              ]}
              fetchPage={async (request, signal) => {
                const result = await reads.list(
                  "units",
                  {
                    ...wireCatalogGrid(request),
                    sortBy: unitSorts.find((key) => key === request.sortBy),
                    maxDecimals: (["0", "1", "2", "3"] as const).find(
                      (value) => value === request.filters.maxDecimals,
                    ),
                  },
                  signal,
                );
                if (!result.ok) throw new Error(result.code);
                return result.data;
              }}
            />
          </>
        )}
      </UnitOperations>
    </section>
  );
}

/** Displays explicit list prices and customer overrides without changing quote data. */
export function ProductPricesPreview({
  priceScopes,
}: {
  priceScopes: readonly ("list" | "customer")[];
}) {
  const { labels, locale, fixtures, reads, priceWrites = [] } = useCatalogPreview();
  const [editor, setEditor] = useState<
    ProductPriceRow | "create" | { liveId: number; remove: boolean; opening: number }
  >();
  const [variant, setVariant] = useState("");
  const opening = useRef(0);
  const liveEditor = editor && editor !== "create" && "liveId" in editor ? editor : undefined;
  const detail = useQuery({
    queryKey: ["catalog-management", "price-edit", liveEditor?.liveId, liveEditor?.opening],
    enabled: !!liveEditor,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => {
      if (!liveEditor) throw new Error("Missing selected Price");
      return catalogManagementApi.detail("prices", liveEditor.liveId, signal);
    },
  });
  const row = liveEditor
    ? detail.data?.ok
      ? detail.data.data
      : undefined
    : editor && editor !== "create" && "revision" in editor
      ? editor
      : undefined;
  const format = new Intl.NumberFormat(locale);
  const subject = (price: CatalogManagementDisplayRows["prices"]) =>
    [price.sku, price.unitLabel, price.scopeLabel, format.format(BigInt(price.amount))].join(" · ");
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{labels.prices}</h1>
      <PreviewLookup
        kind="variants"
        name="variantFilter"
        label={labels.variants}
        value={variant}
        onChange={setVariant}
      />
      {(fixtures || priceWrites.includes("createPrice")) && (
        <Button variant="positive" onClick={() => setEditor("create")}>
          {labels.create}
        </Button>
      )}
      <PriceOperations>
        {(submit) => (
          <>
            {liveEditor && !row && (
              <div role="status" className="space-y-2">
                <p>
                  {detail.isPending
                    ? getMessages(locale).grid.loading
                    : detail.data?.ok === false && detail.data.code === "missing"
                      ? labels.missing
                      : labels.failed}
                </p>
                <Button variant="neutral" onClick={() => setEditor(undefined)}>
                  {labels.cancel}
                </Button>
              </div>
            )}
            {editor &&
              (editor === "create" || row) &&
              (liveEditor?.remove && row && "expectedState" in row ? (
                <div className="space-y-2">
                  <p>
                    <bdi>{subject(row)}</bdi>
                  </p>
                  <p>{labels.livePriceRemoveImpact}</p>
                  <Button
                    variant="remove"
                    onClick={() =>
                      submit(
                        "removePrice",
                        { id: row.id, expectedState: row.expectedState },
                        {
                          label: labels.remove,
                          detail: subject(row) + " · " + labels.livePriceRemoveImpact,
                          variant: "remove",
                          affected: ["prices"],
                          after: () => setEditor(undefined),
                        },
                      )
                    }
                  >
                    {labels.remove}
                  </Button>
                  <Button variant="neutral" onClick={() => setEditor(undefined)}>
                    {labels.cancel}
                  </Button>
                </div>
              ) : (
                <PricePreviewForm
                  key={editor === "create" ? editor : row?.id}
                  initialVariant={variant}
                  row={row}
                  priceScopes={priceScopes}
                  submit={submit}
                  close={() => setEditor(undefined)}
                />
              ))}
            <CatalogGrid<CatalogManagementDisplayRows["prices"]>
              key={variant}
              view="prices"
              selected={variant}
              initialSort="variant"
              filters={
                priceScopes.length === 2
                  ? [
                      {
                        field: "scope",
                        label: labels.priceScope,
                        options: [
                          { value: "list", label: labels.priceList },
                          { value: "customer", label: labels.fixedCustomerPrice },
                        ],
                      },
                    ]
                  : []
              }
              rowActionSubject={(row) => row.sku + " — " + row.unitLabel + " — " + row.scopeLabel}
              columns={[
                {
                  key: "variant",
                  header: labels.variants,
                  sortBy: "variant",
                  cell: (row) => (
                    <bdi>
                      {row.variantLabel} ({row.sku})
                    </bdi>
                  ),
                },
                {
                  key: "unit",
                  header: labels.unit,
                  sortBy: "unit",
                  cell: (row) => <bdi>{row.unitLabel}</bdi>,
                },
                {
                  key: "scope",
                  header: labels.priceScope,
                  sortBy: "scope",
                  cell: (row) => (
                    <>
                      {row.customerId === null ? labels.priceList : labels.fixedCustomerPrice} —{" "}
                      <bdi>{row.scopeLabel}</bdi>
                    </>
                  ),
                },
                {
                  key: "amount",
                  header: labels.priceAmount,
                  sortBy: "amount",
                  cell: (row) => <bdi>{format.format(BigInt(row.amount))}</bdi>,
                },
              ]}
              rowActions={(row) => [
                ...(fixtures || priceWrites.includes("editPrice")
                  ? [
                      {
                        id: "edit",
                        label: labels.edit,
                        variant: "update" as const,
                        onSelect: () =>
                          setEditor(
                            "revision" in row && fixtures
                              ? row
                              : { liveId: row.id, remove: false, opening: ++opening.current },
                          ),
                      },
                    ]
                  : []),
                ...(fixtures || priceWrites.includes("removePrice")
                  ? [
                      {
                        id: "remove",
                        label: labels.remove,
                        variant: "remove" as const,
                        onSelect: () => {
                          if ("revision" in row && fixtures)
                            submit(
                              "removePrice",
                              { id: row.id, expectedRevision: row.revision },
                              {
                                label: labels.remove,
                                detail: subject(row) + " · " + labels.priceRemoveImpact,
                                variant: "remove",
                                affected: ["prices"],
                              },
                            );
                          else
                            setEditor({ liveId: row.id, remove: true, opening: ++opening.current });
                        },
                      },
                    ]
                  : []),
              ]}
              fetchPage={async (request, signal) => {
                const result = await reads.list(
                  "prices",
                  {
                    ...wireCatalogGrid(request),
                    sortBy: productPriceSorts.find((key) => key === request.sortBy),
                    variantId: variant || undefined,
                    scope: priceScopes.find((scope) => scope === request.filters.scope),
                  },
                  signal,
                );
                if (!result.ok) throw new Error(result.code);
                return result.data;
              }}
            />
          </>
        )}
      </PriceOperations>
    </section>
  );
}
