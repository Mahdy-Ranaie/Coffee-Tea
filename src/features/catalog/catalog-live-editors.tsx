"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CatalogManagementDetails } from "@/application/dto/catalog-management";
import { productDescriptionLimit } from "@/application/validation/product-variant-management";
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

const base = "/staff/catalog/";

/** Loads the current Product write snapshot once per editor opening; create has no detail read. */
export function LiveProductEditor({
  id,
  initialCategory,
}: {
  id?: number;
  initialCategory?: number;
}) {
  const { labels, locale } = useCatalogPreview();
  const query = useQuery({
    queryKey: ["catalog-management-detail", "products", id],
    enabled: id !== undefined,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => catalogManagementApi.detail("products", id!, signal),
  });
  if (id !== undefined && query.isPending)
    return <p role="status">{getMessages(locale).grid.loading}</p>;
  if (id !== undefined && !query.data?.ok)
    return (
      <p role="alert">
        {query.data?.ok === false && query.data.code === "missing" ? labels.missing : labels.failed}
      </p>
    );
  return (
    <ProductFields
      key={id ?? "create"}
      row={id !== undefined && query.data?.ok ? query.data.data : undefined}
      initialCategory={initialCategory}
    />
  );
}

/** Preserves long legacy descriptions by omitting unchanged text from guarded PATCH. */
function ProductFields({
  row: initialRow,
  initialCategory,
}: {
  row?: CatalogManagementDetails["products"];
  initialCategory?: number;
}) {
  const { labels } = useCatalogPreview();
  const router = useRouter();
  // Keep the original state token bound to the draft even if the cached detail refreshes.
  const [row] = useState(initialRow);
  const [category, setCategory] = useState(String(row?.categoryId ?? initialCategory ?? ""));
  const [descriptionChanged, setDescriptionChanged] = useState(false);
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">
        {labels.products} — {row ? labels.edit : labels.create}
      </h1>
      <Link href={base + "products"} className="underline">
        {labels.back}
      </Link>
      <ProductVariantOperations>
        {(submit) => (
          <form
            className="grid gap-3 sm:grid-cols-2"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const description = String(data.get("description") ?? "");
              const fields = { categoryId: Number(category), name: String(data.get("name") ?? "") };
              const options = {
                label: row ? labels.save : labels.create,
                detail: fields.name,
                variant: row ? ("update" as const) : ("positive" as const),
                affected: ["products", "variants", "prices"] as const,
                after: () => router.push(base + "products"),
              };
              if (row)
                submit(
                  "editProduct",
                  {
                    ...fields,
                    id: row.id,
                    expectedState: row.expectedState,
                    ...(descriptionChanged &&
                    description !== row.description.replace(/\r\n?/g, "\n")
                      ? { description }
                      : {}),
                  },
                  options,
                );
              else submit("createProduct", { ...fields, description }, options);
            }}
          >
            <PreviewField name="name" label={labels.name} required>
              {(props) => (
                <input
                  {...props}
                  className={previewControl}
                  name="name"
                  maxLength={160}
                  defaultValue={row?.name}
                />
              )}
            </PreviewField>
            <PreviewLookup
              kind="categories"
              name="categoryId"
              label={labels.category}
              value={category}
              selectedLabel={row?.categoryLabel}
              onChange={setCategory}
              required
            />
            <div className="sm:col-span-2">
              <PreviewField name="description" label={labels.description}>
                {(props) => (
                  <textarea
                    {...props}
                    name="description"
                    onChange={() => setDescriptionChanged(true)}
                    defaultValue={row?.description}
                    maxLength={
                      row && row.description.length > productDescriptionLimit
                        ? undefined
                        : productDescriptionLimit
                    }
                    className={previewControl + " min-h-24 py-2"}
                  />
                )}
              </PreviewField>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant={row ? "update" : "positive"}>
                {row ? labels.save : labels.create}
              </Button>
              <Link className={buttonStyles("neutral")} href={base + "products"}>
                {labels.cancel}
              </Link>
            </div>
          </form>
        )}
      </ProductVariantOperations>
    </section>
  );
}

/** Loads the existing Variant snapshot for metadata editing; conversion and lifecycle inputs are unavailable. */
export function LiveVariantEditor({ id }: { id: number }) {
  const { labels, locale } = useCatalogPreview();
  const query = useQuery({
    queryKey: ["catalog-management-detail", "variants", id],
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => catalogManagementApi.detail("variants", id, signal),
  });
  if (query.isPending) return <p role="status">{getMessages(locale).grid.loading}</p>;
  if (!query.data?.ok)
    return (
      <p role="alert">
        {query.data?.ok === false && query.data.code === "missing" ? labels.missing : labels.failed}
      </p>
    );
  return <VariantFields key={id} row={query.data.data} />;
}

/** Variant metadata sends only name and any changed barcode plus the canonical state token. */
function VariantFields({ row: initialRow }: { row: CatalogManagementDetails["variants"] }) {
  const { labels, locale } = useCatalogPreview();
  const router = useRouter();
  const [row] = useState(initialRow);
  const back = base + "variants?productId=" + row.productId;
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">
        {labels.variants} — {labels.edit}
      </h1>
      <Link href={back} className="underline">
        {labels.back}
      </Link>
      <ProductVariantOperations>
        {(submit) => (
          <form
            className="grid gap-3 sm:grid-cols-2"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const barcode = String(data.get("barcode") ?? "");
              const name = String(data.get("name") ?? "");
              submit(
                "editVariant",
                {
                  id: row.id,
                  expectedState: row.expectedState,
                  name,
                  ...(barcode !== (row.barcode ?? "") ? { barcode } : {}),
                },
                {
                  label: labels.save,
                  detail: row.sku,
                  variant: "update",
                  affected: ["variants", "prices"],
                  after: () => router.push(back),
                },
              );
            }}
          >
            <PreviewField name="productId" label={labels.product}>
              {(props) => (
                <input {...props} className={previewControl} value={row.productLabel} readOnly />
              )}
            </PreviewField>
            <PreviewField name="sku" label={labels.sku}>
              {(props) => (
                <input {...props} className={previewControl} value={row.sku} readOnly dir="ltr" />
              )}
            </PreviewField>
            <PreviewField name="name" label={labels.name} required>
              {(props) => (
                <input
                  {...props}
                  className={previewControl}
                  name="name"
                  defaultValue={row.name}
                  maxLength={160}
                />
              )}
            </PreviewField>
            <PreviewField name="barcode" label={labels.barcode}>
              {(props) => (
                <input
                  {...props}
                  className={previewControl}
                  name="barcode"
                  defaultValue={row.barcode ?? ""}
                  maxLength={100}
                  dir="ltr"
                />
              )}
            </PreviewField>
            <div className="sm:col-span-2">
              <p className="font-medium">
                {labels.baseUnit}: <bdi>{row.baseUnitLabel}</bdi>
              </p>
              <ul>
                {row.sellingUnits.map((unit) => (
                  <li key={unit.unitId}>
                    <bdi>{unit.label}</bdi> ?{" "}
                    {new Intl.NumberFormat(locale).format(unit.baseFactor)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant="update">
                {labels.save}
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
