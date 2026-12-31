import "server-only";
import { primaryDevelopmentSqlSelected } from "./isolated-sql-server";
import { restrictedPrimaryRuntimeConfigured } from "./restricted-runtime";

/** Common legacy primary gate, separate from preview and title-aware deployments. */
function legacyPrimaryEnabled() {
  return (
    primaryDevelopmentSqlSelected() &&
    process.env.PRODUCT_FLOW_MULTILINGUAL_TITLES !== "1" &&
    process.env.CATALOG_MANAGEMENT_PREVIEW !== "true"
  );
}

/** Product create, metadata and publication require their own verified deployment. */
export function productWritesEnabled() {
  return legacyPrimaryEnabled() && process.env.PRODUCT_FLOW_PRODUCT_WRITES_ENABLED === "1";
}
/** Variant metadata alone requires the verified Product and Variant metadata deployments. */
export function variantMetadataWritesEnabled() {
  return productWritesEnabled() && process.env.PRODUCT_FLOW_VARIANT_METADATA_WRITES_ENABLED === "1";
}

/** Enables the separately verified Variant creation and conversion deployment. */
export function variantConversionWritesEnabled() {
  return (
    variantMetadataWritesEnabled() &&
    process.env.PRODUCT_FLOW_VARIANT_CONVERSION_WRITES_ENABLED === "1"
  );
}

/** Price writes require the separately verified Price deployment and its Variant dependency. */
export function priceWritesEnabled() {
  return variantConversionWritesEnabled() && process.env.PRODUCT_FLOW_PRICE_WRITES_ENABLED === "1";
}

/** Product lifecycle requires its own verified deployment and the restricted runtime security gate. */
export function productLifecycleWritesEnabled() {
  return (
    productWritesEnabled() &&
    process.env.PRODUCT_FLOW_PRODUCT_LIFECYCLE_WRITES_ENABLED === "1" &&
    restrictedPrimaryRuntimeConfigured()
  );
}

/** Variant lifecycle requires the independently deployed Product lifecycle and Variant conversion contracts. */
export function variantLifecycleWritesEnabled() {
  return (
    productLifecycleWritesEnabled() &&
    variantConversionWritesEnabled() &&
    process.env.PRODUCT_FLOW_VARIANT_LIFECYCLE_WRITES_ENABLED === "1"
  );
}
