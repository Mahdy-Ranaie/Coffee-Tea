"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import type {
  CategoryRow,
  CatalogManagementDetails,
  SellingUnit,
} from "@/application/dto/catalog-management";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import { ProductImagePlaceholder } from "@/components/ui/product-image-placeholder";
import {
  PreviewField,
  PreviewLookup,
  PreviewOperations,
  PreviewTitles,
  previewControl,
  type SubmitCategoryCommand,
} from "./catalog-preview-forms";
import { useCatalogFixtures, useCatalogPreview } from "./catalog-preview-provider";

const base = "/staff/catalog/";

function values(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  return (name: string) => String(data.get(name) ?? "");
}

/** Displays a localized error for a malformed or unknown route selection. */
export function PreviewSelectionError({ invalid }: { invalid?: boolean }) {
  const { labels } = useCatalogPreview();
  return (
    <p role="alert" className="rounded-lg border border-destructive p-3 text-destructive">
      {invalid ? labels.invalid : labels.missing}
    </p>
  );
}

/** Creates or edits a category, or presents a separate confirmed subtree move. */
export function CategoryEditor({
  row,
  move,
  submit,
  close,
}: {
  row?: CategoryRow | CatalogManagementDetails["categories"];
  move?: boolean;
  submit: SubmitCategoryCommand;
  close: () => void;
}) {
  const { labels, fixtures } = useCatalogPreview();
  const [parent, setParent] = useState(String(row?.parentId ?? ""));
  const action = move ? labels.moveParent : row ? labels.save : labels.create;
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      noValidate
      onSubmit={(event) => {
        const read = values(event);
        const parentId = parent ? Number(parent) : null;
        const options = {
          label: action,
          detail: move
            ? labels.moveParent +
              " — " +
              (parent
                ? event.currentTarget.querySelector("select")?.selectedOptions[0]?.textContent
                : labels.root)
            : fixtures
              ? labels.preview
              : read("label"),
          variant: row ? ("update" as const) : ("positive" as const),
          after: close,
          affected: ["categories", "products"] as const,
        };
        if (move && row)
          return submit(
            "moveCategory",
            {
              id: row.id,
              ...("revision" in row
                ? { expectedRevision: row.revision }
                : { expectedState: row.expectedState }),
              expectedParentId: row.parentId,
              parentId,
            },
            options,
          );
        const fields = {
          label: read("label"),
          ...(fixtures ? { titleFa: read("titleFa"), titleEn: read("titleEn") } : {}),
        };
        if (row)
          return submit(
            "editCategory",
            {
              id: row.id,
              ...("revision" in row
                ? { expectedRevision: row.revision }
                : { expectedState: row.expectedState }),
              ...fields,
            },
            options,
          );
        submit("createCategory", { code: read("code"), parentId, ...fields }, options);
      }}
    >
      {!move && (
        <>
          <PreviewField name="code" label={labels.code} hint={labels.codeHint} required>
            {(props) => (
              <input
                {...props}
                className={previewControl}
                name="code"
                defaultValue={row?.code}
                maxLength={60}
                readOnly={!!row}
              />
            )}
          </PreviewField>
          <PreviewField name="label" label={labels.label} required>
            {(props) => (
              <input
                {...props}
                className={previewControl}
                name="label"
                defaultValue={row?.label}
                maxLength={100}
              />
            )}
          </PreviewField>
          {fixtures && <PreviewTitles titleFa={row?.titleFa} titleEn={row?.titleEn} />}
        </>
      )}
      {(!row || move) && (
        <PreviewLookup
          kind="categories"
          name="parentId"
          label={labels.parent}
          value={parent}
          onChange={setParent}
          emptyLabel={labels.root}
          showBreadcrumb
        />
      )}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" variant={row ? "update" : "positive"}>
          {action}
        </Button>
        <Button type="button" variant="neutral" onClick={close}>
          {labels.cancel}
        </Button>
      </div>
    </form>
  );
}

/** Product management editor with independent bilingual fields. */
export function ProductEditor({ id, initialCategory }: { id?: number; initialCategory?: number }) {
  const { adapter, labels } = useCatalogFixtures();
  const router = useRouter();
  const result = id === undefined ? undefined : adapter.product(id);
  const item = result?.ok ? result.data : undefined;
  const [category, setCategory] = useState(String(item?.categoryId ?? initialCategory ?? ""));
  if (result && !result.ok) return <PreviewSelectionError />;
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">
        {labels.products} — {item ? labels.edit : labels.create}
      </h1>
      <Link href={base + "products"} className="underline">
        {labels.back}
      </Link>
      {item && (
        <div className="max-w-52 space-y-2">
          <ProductImagePlaceholder />
        </div>
      )}
      <PreviewOperations>
        {(submit) => (
          <form
            className="grid gap-3 sm:grid-cols-2"
            noValidate
            onSubmit={(event) => {
              const read = values(event);
              const fields = {
                categoryId: Number(category),
                name: read("name"),
                description: read("description"),
                titleFa: read("titleFa"),
                titleEn: read("titleEn"),
              };
              const options = {
                label: item ? labels.save : labels.create,
                detail: labels.preview,
                variant: item ? ("update" as const) : ("positive" as const),
                affected: ["products", "variants"] as const,
                after: () => router.push(base + "products"),
              };
              if (item)
                submit(
                  "editProduct",
                  { ...fields, id: item.id, expectedRevision: item.revision },
                  options,
                );
              else submit("createProduct", fields, options);
            }}
          >
            <PreviewField name="name" label={labels.name} required>
              {(props) => (
                <input
                  {...props}
                  className={previewControl}
                  name="name"
                  maxLength={160}
                  defaultValue={item?.name}
                />
              )}
            </PreviewField>
            <PreviewLookup
              kind="categories"
              name="categoryId"
              label={labels.category}
              value={category}
              selectedLabel={item?.categoryLabel}
              onChange={setCategory}
              required
            />
            <PreviewTitles titleFa={item?.titleFa} titleEn={item?.titleEn} />
            <div className="sm:col-span-2">
              <PreviewField name="description" label={labels.description}>
                {(props) => (
                  <textarea
                    {...props}
                    name="description"
                    defaultValue={item?.description}
                    className={previewControl + " min-h-24 py-2"}
                  />
                )}
              </PreviewField>
            </div>
            <div className="flex gap-2">
              <Button type="submit" variant={item ? "update" : "positive"}>
                {item ? labels.save : labels.create}
              </Button>
              <Link className={buttonStyles("neutral")} href={base + "products"}>
                {labels.cancel}
              </Link>
            </div>
          </form>
        )}
      </PreviewOperations>
    </section>
  );
}

type UnitDraft = { key: number; unitId: string; baseFactor: string };
function unitDraft(unit: SellingUnit, index: number): UnitDraft {
  return { key: index, unitId: String(unit.unitId), baseFactor: String(unit.baseFactor) };
}

/** Variant editor preserves exact SKU and the immutable owning product after creation. */
export function VariantEditor({ id, initialProduct }: { id?: number; initialProduct?: number }) {
  const { adapter, labels, locale } = useCatalogFixtures();
  const router = useRouter();
  const result = id === undefined ? undefined : adapter.variant(id);
  const item = result?.ok ? result.data : undefined;
  const [product, setProduct] = useState(String(item?.productId ?? initialProduct ?? ""));
  const [baseUnit, setBaseUnit] = useState(String(item?.baseUnitId ?? ""));
  const [units, setUnits] = useState<UnitDraft[]>(() => item?.sellingUnits.map(unitDraft) ?? []);
  const back =
    base +
    "variants" +
    (item || initialProduct ? "?productId=" + (item?.productId ?? initialProduct) : "");
  const selectedProduct = item ? adapter.product(item.productId) : undefined;
  const productLabel = selectedProduct?.ok
    ? resolveLocalizedTitle(locale, selectedProduct.data, selectedProduct.data.name)
    : item?.productLabel;
  if (result && !result.ok) return <PreviewSelectionError />;
  const updateUnit = (index: number, patch: Partial<UnitDraft>) =>
    setUnits((current) =>
      current.map((unit, position) => (position === index ? { ...unit, ...patch } : unit)),
    );
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">
        {labels.variants} — {item ? labels.edit : labels.create}
      </h1>
      <Link href={back} className="underline">
        {labels.back}
      </Link>
      <PreviewOperations>
        {(submit) => (
          <form
            className="grid gap-3 sm:grid-cols-2"
            noValidate
            onSubmit={(event) => {
              const read = values(event);
              const fields = {
                name: read("name"),
                barcode: read("barcode"),
                titleFa: read("titleFa"),
                titleEn: read("titleEn"),
                baseUnitId: Number(baseUnit),
                sellingUnits: units.map(({ unitId, baseFactor }) => ({
                  unitId: Number(unitId),
                  baseFactor: /^[0-9]+$/.test(baseFactor) ? Number(baseFactor) : Number.NaN,
                })),
              };
              const options = {
                label: item ? labels.save : labels.create,
                detail: labels.preview,
                variant: item ? ("update" as const) : ("positive" as const),
                affected: ["variants"] as const,
                after: () => router.push(back),
              };
              if (item)
                submit(
                  "editVariant",
                  { id: item.id, expectedRevision: item.revision, ...fields },
                  options,
                );
              else
                submit(
                  "createVariant",
                  { productId: Number(product), sku: read("sku"), ...fields },
                  options,
                );
            }}
          >
            {item ? (
              <PreviewField name="productId" label={labels.product} required>
                {(props) => (
                  <input
                    {...props}
                    className={previewControl}
                    value={productLabel ?? product}
                    readOnly
                  />
                )}
              </PreviewField>
            ) : (
              <PreviewLookup
                kind="products"
                name="productId"
                label={labels.product}
                value={product}
                onChange={setProduct}
                required
              />
            )}
            <PreviewField name="sku" label={labels.sku} required hint={labels.skuHint}>
              {(props) => (
                <input
                  {...props}
                  className={previewControl}
                  name="sku"
                  dir="ltr"
                  maxLength={100}
                  defaultValue={item?.sku}
                  readOnly={!!item}
                />
              )}
            </PreviewField>
            <PreviewField name="name" label={labels.name} required>
              {(props) => (
                <input
                  {...props}
                  className={previewControl}
                  name="name"
                  maxLength={160}
                  defaultValue={item?.name}
                />
              )}
            </PreviewField>
            <PreviewField name="barcode" label={labels.barcode} hint={labels.skuHint}>
              {(props) => (
                <input
                  {...props}
                  className={previewControl}
                  name="barcode"
                  dir="ltr"
                  maxLength={100}
                  defaultValue={item?.barcode ?? ""}
                />
              )}
            </PreviewField>
            <PreviewTitles titleFa={item?.titleFa} titleEn={item?.titleEn} />
            <PreviewLookup
              kind="units"
              name="baseUnitId"
              label={labels.baseUnit}
              value={baseUnit}
              onChange={(value) => {
                setBaseUnit(value);
                if (!units.length && value) setUnits([{ key: 0, unitId: value, baseFactor: "1" }]);
              }}
              required
            />
            <fieldset className="space-y-3 rounded-lg border p-3 sm:col-span-2">
              <legend className="px-2 font-semibold">{labels.units}</legend>
              <p className="text-sm text-muted-foreground">{labels.unitsHint}</p>
              {units.map((unit, index) => (
                <div key={unit.key} className="grid items-end gap-3 sm:grid-cols-3">
                  <PreviewLookup
                    kind="units"
                    name={"sellingUnits." + index + ".unitId"}
                    label={labels.unit}
                    value={unit.unitId}
                    compatibleWith={baseUnit ? Number(baseUnit) : undefined}
                    onChange={(unitId) => updateUnit(index, { unitId })}
                    required
                  />
                  <PreviewField
                    name={"sellingUnits." + index + ".baseFactor"}
                    label={labels.factor}
                    required
                  >
                    {(props) => (
                      <input
                        {...props}
                        className={previewControl}
                        inputMode="numeric"
                        value={unit.baseFactor}
                        onChange={(event) => updateUnit(index, { baseFactor: event.target.value })}
                      />
                    )}
                  </PreviewField>
                  <Button
                    type="button"
                    variant="remove"
                    onClick={() =>
                      setUnits((current) => current.filter(({ key }) => key !== unit.key))
                    }
                  >
                    {labels.remove}
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="positive"
                onClick={() =>
                  setUnits((current) => [
                    ...current,
                    {
                      key: Math.max(-1, ...current.map(({ key }) => key)) + 1,
                      unitId: "",
                      baseFactor: "",
                    },
                  ])
                }
              >
                {labels.add}
              </Button>
            </fieldset>
            <div className="flex gap-2">
              <Button type="submit" variant={item ? "update" : "positive"}>
                {item ? labels.save : labels.create}
              </Button>
              <Link className={buttonStyles("neutral")} href={back}>
                {labels.cancel}
              </Link>
            </div>
          </form>
        )}
      </PreviewOperations>
    </section>
  );
}
