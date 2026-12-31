"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import { getMessages } from "@/lib/messages";
import { catalogManagementApi } from "./catalog-management-api";
import { Button } from "@/components/ui/button";
import { ProductVariantOperations } from "./catalog-preview-forms";
import { useCatalogPreview } from "./catalog-preview-provider";
import type { CatalogManagementDetails } from "@/application/dto/catalog-management";

/** Confirmed lifecycle controls use the exact detail snapshot and the independent operation grant. */
export function CatalogLifecycleControls({
  row,
  refreshing,
  onRefresh,
}: {
  row: CatalogManagementDetails["products"] | CatalogManagementDetails["variants"];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { labels, productVariantWrites } = useCatalogPreview();
  const product = "description" in row;
  const operation = product
    ? row.active
      ? "archiveProduct"
      : "restoreProduct"
    : row.active
      ? "archiveVariant"
      : "restoreVariant";
  if (!productVariantWrites.includes(operation)) return null;
  if (product && !row.active && row.lifecycleArchived !== true)
    return <p role="status">{labels.legacyRestoreBlocked}</p>;
  const expectedState = product ? row.lifecycleExpectedState : row.expectedState;
  if (!expectedState) return null;
  const label = row.active ? labels.archive : labels.restore;
  const impact = row.active
    ? labels.lifecycleArchiveImpact
    : product
      ? labels.lifecycleRestoreProduct
      : labels.lifecycleRestoreVariant;
  return (
    <ProductVariantOperations>
      {(submit) => (
        <div className="flex flex-wrap gap-2">
          <Button
            variant={row.active ? "remove" : "recover"}
            disabled={refreshing}
            onClick={() =>
              submit(
                operation,
                { id: row.id, expectedState },
                {
                  label,
                  detail: row.name + " — " + impact,
                  variant: row.active ? "remove" : "recover",
                  affected: product ? ["products", "variants", "prices"] : ["variants", "prices"],
                },
              )
            }
          >
            {label}
          </Button>
          <Button variant="neutral" disabled={refreshing} onClick={onRefresh}>
            {labels.lifecycleRefresh}
          </Button>
        </div>
      )}
    </ProductVariantOperations>
  );
}

/** Presents an authorized SQL-backed detail without mounting a fixture editor. */
export function CatalogManagementDetail({
  view,
  id,
}: {
  view: "products" | "variants";
  id: number;
}) {
  const { labels, locale, productVariantWrites } = useCatalogPreview();
  const messages = getMessages(locale).grid;
  const query = useQuery({
    queryKey: ["catalog-management-detail", view, id],
    queryFn: ({ signal }) => catalogManagementApi.detail(view, id, signal),
  });
  if (query.isPending) return <p role="status">{messages.loading}</p>;
  if (query.data?.ok === false && query.data.code === "missing")
    return <p role="alert">{labels.missing}</p>;
  if (query.isError || !query.data?.ok) return <p role="alert">{messages.error}</p>;

  const row = query.data.data;
  const fields: [string, string][] = [
    [labels.id, String(row.id)],
    [labels.titleFa, row.titleFa ?? "—"],
    [labels.titleEn, row.titleEn ?? "—"],
    [
      labels.active,
      row.active
        ? labels.enabled
        : "lifecycleArchived" in row
          ? row.lifecycleArchived
            ? labels.archived
            : labels.legacyInactive
          : labels.disabled,
    ],
    ...("description" in row
      ? ([
          [labels.category, row.categoryLabel],
          [labels.published, row.published ? labels.visible : labels.draft],
          [labels.description, row.description],
        ] satisfies [string, string][])
      : ([
          [labels.product, row.productLabel],
          [labels.sku, row.sku],
          [labels.barcode, row.barcode ?? "—"],
          [labels.baseUnit, row.baseUnitLabel],
        ] satisfies [string, string][])),
  ];
  return (
    <section className="space-y-4">
      <Link className="underline" href={"/staff/catalog/" + view}>
        {labels[view]}
      </Link>
      <h1 className="text-xl font-semibold">
        <bdi>{resolveLocalizedTitle(locale, row, row.name)}</bdi>
      </h1>
      <CatalogLifecycleControls
        row={row}
        refreshing={query.isFetching}
        onRefresh={() => void query.refetch()}
      />
      {"description" in row &&
        productVariantWrites.includes("setProductPublished") &&
        (row.active || row.published) && (
          <ProductVariantOperations>
            {(submit) => (
              <Button
                variant={row.published ? "remove" : "positive"}
                onClick={() =>
                  submit(
                    "setProductPublished",
                    { id: row.id, expectedState: row.expectedState, published: !row.published },
                    {
                      label: row.published ? labels.unpublish : labels.publish,
                      detail:
                        row.name +
                        " \u2014 " +
                        (row.published ? labels.unpublishImpact : labels.publishImpact),
                      variant: row.published ? "remove" : "positive",
                      affected: ["products"],
                    },
                  )
                }
              >
                {row.published ? labels.unpublish : labels.publish}
              </Button>
            )}
          </ProductVariantOperations>
        )}
      <dl className="grid gap-3 sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div key={label} className="rounded-lg border p-3">
            <dt className="font-medium">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      {"sellingUnits" in row && (
        <section>
          <h2 className="font-semibold">{labels.units}</h2>
          <ul className="list-inside list-disc">
            {row.sellingUnits.map(({ unitId, label, baseFactor }) => (
              <li key={unitId}>
                <bdi>{label}</bdi> · {new Intl.NumberFormat(locale).format(baseFactor)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
