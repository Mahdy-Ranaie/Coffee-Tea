import "server-only";

import { notFound } from "next/navigation";
import { catalogPreviewAllowed } from "@/features/catalog/catalog-preview-access";
import { requireStaffPageIdentity } from "./staff";
import type { CatalogManagementView } from "@/application/dto/catalog-management";
import { requireCatalogManagementRead } from "@/application/services/catalog-management-read";
import { primaryDevelopmentSqlSelected } from "@/server/config/isolated-sql-server";
import { isAuthorizationError } from "@/application/services/authorization-service";
import {
  categoryWriteActions,
  type CategoryWriteOperation,
} from "@/application/validation/category-management";
import {
  unitWriteActions,
  type UnitWriteOperation,
} from "@/application/validation/unit-management";
import {
  productVariantWriteActions,
  isProductLifecycleOperation,
  isVariantLifecycleOperation,
  type ProductVariantWriteOperation,
} from "@/application/validation/product-variant-management";
import {
  priceWritesEnabled,
  productWritesEnabled,
  variantMetadataWritesEnabled,
  variantConversionWritesEnabled,
  productLifecycleWritesEnabled,
  variantLifecycleWritesEnabled,
} from "@/server/config/product-variant-writes";
import {
  priceWriteActions,
  type PriceWriteOperation,
} from "@/application/validation/price-management";
import { unitWritesEnabled } from "@/server/config/unit-writes";
import { categoryWritesEnabled } from "@/server/config/category-writes";
import { supplierManagementEnabled } from "@/server/config/supplier-writes";
import {
  supplierWriteActions,
  type SupplierWriteOperation,
} from "@/application/validation/supplier-management";

/** Evaluates the same server-side development switch for the sidebar and every preview page. */
export function canOpenCatalogPreview(
  identity: Awaited<ReturnType<typeof requireStaffPageIdentity>>,
) {
  return catalogPreviewAllowed(
    process.env.NODE_ENV,
    process.env.CATALOG_MANAGEMENT_PREVIEW,
    process.env.CATALOG_MANAGEMENT_PREVIEW_ADMINS,
    identity.user,
    identity.user.isActive && identity.user.roles.some((code) => code.toLowerCase() === "admin"),
  );
}

/** Guards preview payload creation using the current verified staff identity and dev-only policy. */
export async function requireCatalogPreview() {
  const identity = await requireStaffPageIdentity();
  if (!canOpenCatalogPreview(identity)) notFound();
  return identity.user.id;
}

/** Determines the live Supplier entry from the same authorized staff context as its page and API. */
export function canOpenSupplierManagement(
  identity: Awaited<ReturnType<typeof requireStaffPageIdentity>>,
) {
  if (!supplierManagementEnabled()) return false;
  try {
    requireCatalogManagementRead(identity, "suppliers");
    return true;
  } catch (error) {
    if (isAuthorizationError(error)) return false;
    throw error;
  }
}

/** Allows fixture mode only by its explicit existing policy. Other access requires live actions. */
export async function requireCatalogScreen(view?: CatalogManagementView | "suppliers") {
  const identity = await requireStaffPageIdentity();
  if (canOpenCatalogPreview(identity))
    return { id: identity.user.id, mode: "preview", priceScope: "both" } as const;
  if (!primaryDevelopmentSqlSelected()) notFound();
  if (view === "suppliers" && !supplierManagementEnabled()) notFound();
  try {
    const priceScope = requireCatalogManagementRead(identity, view);
    const categoryWrites = categoryWritesEnabled()
      ? (Object.keys(categoryWriteActions) as CategoryWriteOperation[]).filter((op) =>
          identity.actions.has(categoryWriteActions[op]),
        )
      : [];
    const unitWrites = unitWritesEnabled()
      ? (Object.keys(unitWriteActions) as UnitWriteOperation[]).filter((op) =>
          identity.actions.has(unitWriteActions[op]),
        )
      : [];
    const productVariantWrites = (
      Object.keys(productVariantWriteActions) as ProductVariantWriteOperation[]
    ).filter(
      (op) =>
        identity.actions.has(productVariantWriteActions[op]) &&
        (isProductLifecycleOperation(op)
          ? productLifecycleWritesEnabled()
          : isVariantLifecycleOperation(op)
            ? variantLifecycleWritesEnabled()
            : op === "editVariant"
              ? variantMetadataWritesEnabled()
              : op === "createVariant" || op === "editVariantUnits"
                ? variantConversionWritesEnabled()
                : productWritesEnabled()),
    );
    const priceWrites =
      priceWritesEnabled() &&
      (identity.actions.has("catalog.prices.list.read") ||
        identity.actions.has("catalog.prices.customer.read"))
        ? (Object.keys(priceWriteActions) as PriceWriteOperation[]).filter((op) =>
            identity.actions.has(priceWriteActions[op]),
          )
        : [];
    const supplierWrites = canOpenSupplierManagement(identity)
      ? (Object.keys(supplierWriteActions) as SupplierWriteOperation[]).filter((op) =>
          identity.actions.has(supplierWriteActions[op]),
        )
      : [];
    return {
      id: identity.user.id,
      mode: "live",
      priceScope,
      categoryWrites,
      unitWrites,
      productVariantWrites,
      priceWrites,
      supplierWrites,
    } as const;
  } catch (error) {
    if (isAuthorizationError(error)) notFound();
    throw error;
  }
}
