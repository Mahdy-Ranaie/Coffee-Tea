"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { CatalogManagementView } from "@/application/dto/catalog-management";
import type { InventoryPreviewView } from "@/application/dto/inventory-preview";
import type { GridRequest, GridFilters } from "@/types/data-grid";
import type { Locale } from "@/lib/preferences";
import { createCatalogManagementPreview } from "./catalog-management-preview";
import { catalogPreviewFixtures } from "./catalog-preview-fixtures";
import { catalogPreviewMessages } from "./catalog-preview-messages";
import { createInventoryPreview } from "./inventory-preview";
import { inventoryPreviewFixtures } from "./inventory-preview-fixtures";
import { catalogManagementApi } from "./catalog-management-api";
import type { ProductVariantWriteOperation } from "@/application/validation/product-variant-management";
import type { PriceWriteOperation } from "@/application/validation/price-management";
import type { SupplierWriteOperation } from "@/application/validation/supplier-management";
import type { UnitWriteOperation } from "@/application/validation/unit-management";
import type { CategoryWriteOperation } from "@/application/validation/category-management";

type PreviewGridRequest = GridRequest<string, GridFilters>;
/** Registered views sharing the fixture preview's query lifecycle. */
export type CatalogPreviewView = CatalogManagementView | InventoryPreviewView;

/** Owns fixture changes and grid context for one authorized browser tab. */
function useCatalogState(
  locale: Locale,
  actorId: number,
  mode: "live" | "preview",
  categoryWrites: readonly CategoryWriteOperation[],
  unitWrites: readonly UnitWriteOperation[],
  productVariantWrites: readonly ProductVariantWriteOperation[],
  priceWrites: readonly PriceWriteOperation[],
  supplierWrites: readonly SupplierWriteOperation[],
) {
  // TODO: Fake Data - Replace with SQL Server persistence using Prisma.
  // TODO: CAT-UI-001 - Replace preview mutations and fixture-only reads with separately approved APIs.
  const [fixtures] = useState(() => {
    if (mode === "live") return null;
    const adapter = createCatalogManagementPreview(catalogPreviewFixtures, locale);
    return {
      adapter,
      inventory: createInventoryPreview(inventoryPreviewFixtures, adapter, locale, actorId),
    };
  });
  const [gridState] = useState(() => new Map<string, PreviewGridRequest>());
  const [selections] = useState(() => new Map<string, string>());
  const [revision, setRevision] = useState(0);
  const queryClient = useQueryClient();
  return {
    fixtures,
    mode,
    categoryWrites,
    unitWrites,
    productVariantWrites,
    priceWrites,
    supplierWrites,
    reads: fixtures?.adapter ?? catalogManagementApi,
    gridState,
    selections,
    revision,
    locale,
    labels: catalogPreviewMessages(locale),
    /** Refreshes only affected grid queries and local selector or detail projections. */
    refresh(views: readonly CatalogPreviewView[]) {
      if (mode === "live")
        return Promise.all([
          ...views.map((view) =>
            queryClient.invalidateQueries({ queryKey: ["catalog-management", view] }),
          ),
          ...views
            .filter(
              (view) =>
                view === "units" ||
                view === "categories" ||
                view === "products" ||
                view === "variants" ||
                view === "suppliers",
            )
            .map((view) =>
              queryClient.invalidateQueries({ queryKey: ["catalog-lookup", "live", view] }),
            ),
          ...views.map((view) =>
            queryClient.invalidateQueries({ queryKey: ["catalog-management-detail", view] }),
          ),
          ...(views.includes("units")
            ? [
                queryClient.invalidateQueries({
                  queryKey: ["catalog-management", "unit-compatibilities"],
                }),
              ]
            : []),
          ...(views.some((view) => view !== "suppliers")
            ? [queryClient.invalidateQueries({ queryKey: ["product-catalog"] })]
            : []),
        ]);
      setRevision((value) => value + 1);
      return Promise.all(
        views.map((view) => queryClient.invalidateQueries({ queryKey: ["catalog-preview", view] })),
      );
    },
  };
}

const PreviewContext = createContext<ReturnType<typeof useCatalogState> | null>(null);

/** Keeps preview state separate from public catalog and order caches. */
export function CatalogPreviewProvider({
  children,
  locale,
  actorId,
  mode,
  categoryWrites = [],
  unitWrites = [],
  productVariantWrites = [],
  priceWrites = [],
  supplierWrites = [],
}: {
  children: ReactNode;
  locale: Locale;
  actorId: number;
  mode: "live" | "preview";
  categoryWrites?: readonly CategoryWriteOperation[];
  unitWrites?: readonly UnitWriteOperation[];
  productVariantWrites?: readonly ProductVariantWriteOperation[];
  priceWrites?: readonly PriceWriteOperation[];
  supplierWrites?: readonly SupplierWriteOperation[];
}) {
  const value = useCatalogState(
    locale,
    actorId,
    mode,
    categoryWrites,
    unitWrites,
    productVariantWrites,
    priceWrites,
    supplierWrites,
  );
  const pathname = usePathname();
  const editorAvailable =
    (pathname === "/staff/catalog/categories" && categoryWrites.length > 0) ||
    (pathname === "/staff/catalog/units" && unitWrites.length > 0) ||
    (pathname === "/staff/catalog/prices" && priceWrites.length > 0) ||
    (pathname === "/staff/catalog/suppliers" && supplierWrites.length > 0) ||
    (pathname.startsWith("/staff/catalog/products") &&
      productVariantWrites.some(
        (op) =>
          op === "createProduct" ||
          op === "editProduct" ||
          op === "setProductPublished" ||
          op === "archiveProduct" ||
          op === "restoreProduct",
      )) ||
    (pathname.startsWith("/staff/catalog/variants") &&
      productVariantWrites.some(
        (op) =>
          op === "editVariant" ||
          op === "createVariant" ||
          op === "editVariantUnits" ||
          op === "archiveVariant" ||
          op === "restoreVariant",
      ));
  return (
    <PreviewContext.Provider value={value}>
      {(mode === "preview" || !editorAvailable) && (
        <p className="mb-4 text-sm text-muted-foreground" role="note">
          {mode === "preview" ? value.labels.preview : value.labels.readOnly}
        </p>
      )}
      {children}
    </PreviewContext.Provider>
  );
}

/** Provides the current authorized browser preview model to member screens. */
export function useCatalogPreview() {
  const preview = useContext(PreviewContext);
  if (!preview) throw new Error("Missing catalog preview composition");
  return preview;
}

/** Restricts editor and stock fixture components to the explicit preview composition. */
export function useCatalogFixtures() {
  const catalog = useCatalogPreview();
  if (!catalog.fixtures) throw new Error("Missing catalog fixture composition");
  return { ...catalog, ...catalog.fixtures };
}
