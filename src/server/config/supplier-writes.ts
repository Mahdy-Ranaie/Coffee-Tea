import "server-only";
import { primaryDevelopmentSqlSelected } from "./isolated-sql-server";

/** Supplier live access requires its separately verified table and guarded deployment. */
export function supplierManagementEnabled() {
  return (
    primaryDevelopmentSqlSelected() &&
    process.env.CATALOG_MANAGEMENT_PREVIEW !== "true" &&
    process.env.PRODUCT_FLOW_SUPPLIER_WRITES_ENABLED === "1"
  );
}
