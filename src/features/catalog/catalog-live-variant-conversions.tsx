"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CatalogManagementDetails } from "@/application/dto/catalog-management";
import { variantSellingUnitLimit } from "@/application/validation/product-variant-management";
import { Button, buttonStyles } from "@/components/ui/button";
import { getMessages } from "@/lib/messages";
import { catalogManagementApi } from "./catalog-management-api";
import {
  PreviewField,
  PreviewLookup,
  ProductVariantOperations,
  previewControl,
} from "./catalog-preview-forms";
import { useCatalogPreview } from "./catalog-preview-provider";

/** Loads the canonical snapshot for conversion updates; creation uses the contextual Product selector. */
export function LiveVariantConversionEditor({
  id,
  initialProduct,
}: {
  id?: number;
  initialProduct?: number;
}) {
  const { labels, locale } = useCatalogPreview();
  const query = useQuery({
    queryKey: ["catalog-management-detail", "variants", id],
    enabled: id !== undefined,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => catalogManagementApi.detail("variants", id!, signal),
  });
  if (id !== undefined && query.isPending)
    return <p role="status">{getMessages(locale).grid.loading}</p>;
  if (id !== undefined && !query.data?.ok) return <p role="alert">{labels.failed}</p>;
  return (
    <ConversionFields
      key={id ?? "create"}
      initialRow={query.data?.ok ? query.data.data : undefined}
      initialProduct={initialProduct}
    />
  );
}

type ConversionDraft = { unitId: number; label: string; factor: string };

/** Retains the full desired-set draft and original state token through confirmation and failed writes. */
function ConversionFields({
  initialRow,
  initialProduct,
}: {
  initialRow?: CatalogManagementDetails["variants"];
  initialProduct?: number;
}) {
  const { labels, locale } = useCatalogPreview();
  const router = useRouter();
  const grid = getMessages(locale).grid;
  const [row] = useState(initialRow);
  const [product, setProduct] = useState(String(row?.productId ?? initialProduct ?? ""));
  const [base, setBase] = useState(String(row?.baseUnitId ?? ""));
  const [draft, setDraft] = useState<ConversionDraft[]>(
    () =>
      row?.sellingUnits.map((u) => ({
        unitId: u.unitId,
        label: u.label,
        factor: String(u.baseFactor),
      })) ?? [],
  );
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState("");
  const pairs = useQuery({
    queryKey: ["catalog-management", "unit-compatibilities", base, page],
    enabled: !!base,
    staleTime: 0,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) =>
      catalogManagementApi.unitCompatibilities(
        {
          baseUnitId: base,
          page: String(page),
          pageSize: "25",
          sortBy: "selling",
          sortOrder: "asc",
        },
        signal,
      ),
  });
  const available = pairs.data?.ok ? pairs.data.data : undefined;
  const selling = draft.filter((item) => item.unitId !== Number(base));
  const back = "/staff/catalog/variants" + (product ? "?productId=" + product : "");
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">
        {labels.variants} — {row ? labels.units : labels.create}
      </h1>
      <Link href={back} className="underline">
        {labels.back}
      </Link>
      <ProductVariantOperations>
        {(submit) => (
          <form
            noValidate
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const inputs = new FormData(event.currentTarget);
              const fields = {
                baseUnitId: Number(base),
                sellingUnits: [
                  { unitId: Number(base), baseFactor: 1 },
                  ...selling.map((item) => ({
                    unitId: item.unitId,
                    baseFactor: /^[0-9]+$/.test(item.factor) ? Number(item.factor) : Number.NaN,
                  })),
                ],
              };
              const options = {
                label: row ? labels.save : labels.create,
                detail: row?.sku ?? String(inputs.get("sku") ?? ""),
                variant: row ? ("update" as const) : ("positive" as const),
                affected: ["variants", "products", "prices"] as const,
                after: () => router.push(back),
              };
              if (row)
                submit(
                  "editVariantUnits",
                  { ...fields, id: row.id, expectedState: row.expectedState },
                  options,
                );
              else
                submit(
                  "createVariant",
                  {
                    ...fields,
                    productId: Number(product),
                    sku: String(inputs.get("sku") ?? ""),
                    name: String(inputs.get("name") ?? ""),
                    barcode: String(inputs.get("barcode") ?? ""),
                  },
                  options,
                );
            }}
          >
            {row ? (
              <>
                <p>
                  {labels.product}: {row.productLabel}
                </p>
                <p>
                  {labels.sku}: <bdi>{row.sku}</bdi>
                </p>
              </>
            ) : (
              <>
                <PreviewLookup
                  kind="products"
                  name="productId"
                  label={labels.product}
                  value={product}
                  onChange={setProduct}
                  required
                />
                <PreviewField name="sku" label={labels.sku} hint={labels.skuHint} required>
                  {(props) => (
                    <input
                      {...props}
                      className={previewControl}
                      name="sku"
                      maxLength={100}
                      dir="ltr"
                    />
                  )}
                </PreviewField>
                <PreviewField name="name" label={labels.name} required>
                  {(props) => (
                    <input {...props} className={previewControl} name="name" maxLength={160} />
                  )}
                </PreviewField>
                <PreviewField name="barcode" label={labels.barcode}>
                  {(props) => (
                    <input
                      {...props}
                      className={previewControl}
                      name="barcode"
                      maxLength={100}
                      dir="ltr"
                    />
                  )}
                </PreviewField>
              </>
            )}
            <PreviewLookup
              kind="units"
              name="baseUnitId"
              label={labels.baseUnit}
              value={base}
              selectedLabel={Number(base) === row?.baseUnitId ? row.baseUnitLabel : undefined}
              required
              onChange={(value) => {
                setBase(value);
                setSelected("");
                setPage(1);
              }}
            />
            <div className="sm:col-span-2 space-y-3">
              <h2 className="font-medium">{labels.units}</h2>
              {base && (
                <p>
                  {labels.baseUnit} - {labels.factor}: 1
                </p>
              )}
              {selling.map((item) => (
                <div key={item.unitId} className="flex flex-wrap gap-2 items-center">
                  <span>{item.label}</span>
                  <label>
                    {labels.factor}
                    <input
                      className={previewControl}
                      value={item.factor}
                      inputMode="numeric"
                      onChange={(e) =>
                        setDraft((current) =>
                          current.map((r) =>
                            r.unitId === item.unitId ? { ...r, factor: e.target.value } : r,
                          ),
                        )
                      }
                    />
                  </label>
                  <Button
                    type="button"
                    variant="remove"
                    onClick={() =>
                      setDraft((current) => current.filter((r) => r.unitId !== item.unitId))
                    }
                  >
                    {labels.remove}
                  </Button>
                </div>
              ))}
              {base && pairs.isPending && <p role="status">{grid.loading}</p>}
              {base && (pairs.isError || pairs.data?.ok === false) && (
                <p role="alert">
                  {labels.failed}{" "}
                  <Button type="button" onClick={() => void pairs.refetch()}>
                    {labels.retry}
                  </Button>
                </p>
              )}
              {available && (
                <div className="flex flex-wrap gap-2 items-center">
                  <label>
                    {labels.unit}
                    <select
                      className={previewControl}
                      value={selected}
                      onChange={(e) => setSelected(e.target.value)}
                    >
                      <option value="">{labels.unit}</option>
                      {available.items
                        .filter(
                          (pair) => !selling.some((item) => item.unitId === pair.sellingUnitId),
                        )
                        .map((pair) => (
                          <option key={pair.sellingUnitId} value={pair.sellingUnitId}>
                            {pair.sellingLabel} ({pair.sellingCode})
                          </option>
                        ))}
                    </select>
                  </label>
                  <Button
                    type="button"
                    disabled={!selected || selling.length >= variantSellingUnitLimit - 1}
                    onClick={() => {
                      const pair = available.items.find(
                        (item) => item.sellingUnitId === Number(selected),
                      );
                      if (pair)
                        setDraft((current) => [
                          ...current,
                          { unitId: pair.sellingUnitId, label: pair.sellingLabel, factor: "" },
                        ]);
                      setSelected("");
                    }}
                  >
                    {labels.add}
                  </Button>
                  <Button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => {
                      setSelected("");
                      setPage((p) => p - 1);
                    }}
                  >
                    {grid.previous}
                  </Button>
                  <Button
                    type="button"
                    disabled={page >= available.totalPages}
                    onClick={() => {
                      setSelected("");
                      setPage((p) => p + 1);
                    }}
                  >
                    {grid.next}
                  </Button>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant={row ? "update" : "positive"}>
                {row ? labels.save : labels.create}
              </Button>
              <Link className={buttonStyles("neutral")} href={back}>
                {labels.cancel}
              </Link>
            </div>
          </form>
        )}
      </ProductVariantOperations>
    </section>
  );
}
