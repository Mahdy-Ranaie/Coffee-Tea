import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import type { ProductVariantWriteOperation } from "@/application/validation/product-variant-management";
import { catalogManagementId } from "@/application/validation/catalog-management";
import {
  requireCatalogPreview,
  requireCatalogScreen,
} from "@/server/authorization/catalog-preview";
import { PreviewRouteSelection } from "./catalog-preview-grids";

/** Next page query shape for validated catalog preview route selections. */
export type CatalogPreviewSearch = Promise<Record<string, string | string[] | undefined>>;

/** Parses a single positive INT without accepting aliases, repeated keys or overflow. */
export function parsePreviewId(raw: string | string[] | undefined) {
  if (raw === undefined) return { invalid: false };
  if (typeof raw !== "string" || !/^[1-9][0-9]*$/.test(raw)) return { invalid: true };
  const id = catalogManagementId.safeParse(Number(raw));
  return id.success ? { id: id.data, invalid: false } : { invalid: true };
}

/** Guards a catalog page and delegates contextual selection to its authorized data source. */
export async function renderCatalogPreview(
  raw: string | string[] | undefined,
  kind: "categories" | "products" | "variants",
  render: (id?: number) => ReactNode,
  access: "preview" | "management" = "preview",
) {
  if (access === "preview") await requireCatalogPreview();
  else await requireCatalogScreen();
  const selection = parsePreviewId(raw);
  return (
    <PreviewRouteSelection {...selection} kind={kind}>
      {render(selection.id)}
    </PreviewRouteSelection>
  );
}

/** Guards the existing editor routes for either explicit fixtures or the independently authorized live slice. */
export async function renderProductVariantWrite(
  raw: string | string[] | undefined,
  kind: "categories" | "products" | "variants",
  operation: ProductVariantWriteOperation,
  render: (id: number | undefined, mode: "preview" | "live") => ReactNode,
) {
  const context = await requireCatalogScreen();
  const selection = parsePreviewId(raw);
  if (context.mode === "preview")
    return (
      <PreviewRouteSelection {...selection} kind={kind}>
        {render(selection.id, "preview")}
      </PreviewRouteSelection>
    );
  if (
    !context.productVariantWrites.includes(operation) ||
    selection.invalid ||
    (operation !== "createProduct" && operation !== "createVariant" && selection.id === undefined)
  )
    notFound();
  return operation === "createProduct" || operation === "createVariant" ? (
    <PreviewRouteSelection {...selection} kind={kind}>
      {render(selection.id, "live")}
    </PreviewRouteSelection>
  ) : (
    render(selection.id, "live")
  );
}
