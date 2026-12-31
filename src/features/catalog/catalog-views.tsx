"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import type {
  CustomerCatalogItem,
  PublicCatalogItem,
  SellerCatalogItem,
} from "@/application/dto/catalog";
import { Button } from "@/components/ui/button";
import { ProductImagePlaceholder } from "@/components/ui/product-image-placeholder";
import { displayQuantity, rialFormat } from "@/features/orders/display";
import { getOrderMessages } from "@/features/orders/messages";
import {
  CatalogDensity,
  CatalogImageSize,
  CatalogViewType,
  type CatalogPreferences,
} from "@/lib/catalog-preferences";
import type { Locale } from "@/lib/preferences";
import { getCatalogMessages } from "./messages";

/** A row returned by either the internal or the customer-safe catalog endpoint. */
export type CatalogRow = SellerCatalogItem | CustomerCatalogItem | PublicCatalogItem;

/** Links only public browsing rows to their Product, leaving staff selection and presentation intact. */
export function CatalogProductName({ item, browse }: { item: CatalogRow; browse: boolean }) {
  if (!browse || !("productId" in item)) return item.name;
  return (
    <Link href={`/catalog/${item.productId}`} className="text-primary underline underline-offset-4">
      {item.name}
    </Link>
  );
}

/** Adds a catalog variant to an existing editor, with optional POS unit and quantity. */
export type AddCatalogItem = (item: SellerCatalogItem, unitId?: string, quantity?: string) => void;

const widths = {
  [CatalogImageSize.Small]: 64,
  [CatalogImageSize.Medium]: 144,
  [CatalogImageSize.Large]: 280,
  [CatalogImageSize.ExtraLarge]: 640,
};
const ratios = { square: "1", landscape: "4 / 3", portrait: "3 / 4" };

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Reserves the chosen media space for an owner-provided image or a decorative placeholder. */
export function CatalogImage({
  item,
  preferences,
}: {
  item: CatalogRow;
  preferences: CatalogPreferences;
}) {
  if (preferences.imageSize === CatalogImageSize.Hidden) return null;
  const width = widths[preferences.imageSize];
  return (
    <div
      className="relative w-full overflow-hidden rounded-md bg-muted"
      style={{ maxWidth: width, aspectRatio: ratios[preferences.imageRatio] }}
    >
      {item.thumbnail ? (
        <CatalogPhoto
          key={item.thumbnail}
          source={item.thumbnail}
          width={width}
          fit={preferences.imageFit}
        />
      ) : (
        <ProductImagePlaceholder />
      )}
    </div>
  );
}

/** Requests responsive derivatives and switches to the placeholder if the source cannot load. */
function CatalogPhoto({
  source,
  width,
  fit,
}: {
  source: string;
  width: number;
  fit: CatalogPreferences["imageFit"];
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <ProductImagePlaceholder />;
  return (
    <Image
      src={source}
      alt=""
      fill
      sizes={`(max-width: ${width + 40}px) calc(100vw - 40px), ${width}px`}
      loading="lazy"
      className={fit === "cover" ? "object-cover" : "object-contain"}
      onError={() => setFailed(true)}
    />
  );
}

/** Renders a selling price using the same locale and currency notation as the editor. */
export function CatalogPrice({
  item,
  locale,
  all,
}: {
  item: CatalogRow;
  locale: Locale;
  all?: boolean;
}) {
  const { rial } = getOrderMessages(locale);
  return (all ? item.units : item.units.slice(0, 1)).map((unit) => (
    <span key={unit.id} className="block">
      {rialFormat(unit.price, locale)} {rial} / {unit.label}
    </span>
  ));
}

/** Shows exact allocations only when the server returned a seller selection row. */
export function CatalogAvailability({ item, locale }: { item: CatalogRow; locale: Locale }) {
  const labels = getCatalogMessages(locale);
  if ("allocatedMilli" in item)
    return (
      <bdi>
        {displayQuantity(item.allocatedMilli, locale)} {item.baseUnit}
      </bdi>
    );
  return <span>{item.available ? labels.available : labels.unavailable}</span>;
}

/** Adds a selected variant through the existing editor callback, with inline POS inputs when requested. */
export function CatalogAdd({
  item,
  locale,
  onAdd,
  quick,
}: {
  item: CatalogRow;
  locale: Locale;
  onAdd?: AddCatalogItem;
  quick?: boolean;
}) {
  const [unitId, setUnitId] = useState(item.units[0].id);
  const labels = getOrderMessages(locale);
  if (!onAdd || !("allocatedMilli" in item)) return null;
  if (!quick)
    return (
      <Button
        variant="positive"
        aria-label={labels.add + " " + item.sku}
        onClick={() => onAdd(item)}
      >
        {labels.add}
      </Button>
    );
  const unit = item.units.find((option) => option.id === unitId) ?? item.units[0];
  const step = 10 ** -unit.maxDecimals;
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const quantity = new FormData(event.currentTarget).get("quantity");
        if (typeof quantity === "string") onAdd(item, unit.id, String(Number(quantity)));
      }}
    >
      <label className="grid min-w-0 gap-1 text-sm">
        {labels.unit}
        <select
          value={unit.id}
          onChange={(event) => setUnitId(event.target.value)}
          className="control"
        >
          {item.units.map((option) => (
            <option value={option.id} key={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        {labels.quantity}
        <input
          name="quantity"
          type="number"
          inputMode="decimal"
          step={step}
          min={step}
          max={9_999_999}
          defaultValue="1"
          required
          className="control w-24"
        />
      </label>
      <Button type="submit" variant="positive" aria-label={labels.add + " " + item.sku}>
        {labels.add}
      </Button>
    </form>
  );
}

const spacing = {
  [CatalogDensity.Compact]: "gap-2 p-2 text-sm",
  [CatalogDensity.Comfortable]: "gap-3 p-4",
  [CatalogDensity.Spacious]: "gap-5 p-6",
};

/** Renders responsive gallery, grid, list, POS or showcase views from an already paged result. */
export function CatalogViews({
  rows,
  browse,
  locale,
  preferences,
  onAdd,
}: {
  rows: readonly CatalogRow[];
  browse: boolean;
  locale: Locale;
  preferences: CatalogPreferences;
  onAdd?: AddCatalogItem;
}) {
  const { layout, fields } = preferences;
  const labels = getCatalogMessages(locale);
  const list = layout === CatalogViewType.List;
  const showcase = layout === CatalogViewType.Showcase;
  const gallery = layout === CatalogViewType.Gallery;
  const quick = layout === CatalogViewType.QuickSell;
  return (
    <ul
      data-catalog-layout={layout}
      className={
        list || showcase ? "divide-y divide-border/50" : "catalog-card-grid grid gap-3 p-3"
      }
      style={
        {
          "--catalog-columns": preferences.columns,
          "--catalog-tablet-columns": Math.min(2, preferences.columns),
        } as CSSProperties
      }
    >
      {rows.map((item) => (
        <li
          key={item.id}
          className={
            "flex min-w-0 bg-card " +
            spacing[preferences.density] +
            " " +
            (list
              ? "flex-row items-start"
              : showcase
                ? "flex-col sm:flex-row sm:items-center"
                : gallery
                  ? "flex-col items-center rounded-lg border border-border/60 text-center"
                  : "flex-col rounded-lg border border-border/60")
          }
        >
          <CatalogImage item={item} preferences={preferences} />
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <h3 className={showcase ? "text-xl font-semibold sm:text-2xl" : "font-semibold"}>
                <CatalogProductName item={item} browse={browse} />
              </h3>
              <p className="text-sm text-muted-foreground">{item.variantName}</p>
            </div>
            {fields.includes("description") && item.description && (
              <p className="text-sm text-muted-foreground">{item.description}</p>
            )}
            {(fields.includes("sku") || fields.includes("category")) && (
              <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                {fields.includes("sku") && <bdi>{item.sku}</bdi>}
                {fields.includes("category") && <span>{item.category}</span>}
              </p>
            )}
            {fields.includes("price") && (
              <p className="font-semibold text-primary">
                <CatalogPrice item={item} locale={locale} all={showcase} />
              </p>
            )}
            {fields.includes("availability") && (
              <p className="text-sm">
                {labels.availability}: <CatalogAvailability item={item} locale={locale} />
              </p>
            )}
            <CatalogAdd item={item} locale={locale} onAdd={onAdd} quick={quick} />
          </div>
        </li>
      ))}
    </ul>
  );
}
