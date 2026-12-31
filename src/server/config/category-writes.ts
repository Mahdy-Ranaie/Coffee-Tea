import "server-only";
import { primaryDevelopmentSqlSelected } from "./isolated-sql-server";

/** Enables the legacy category write contract only after its dedicated deployment gate. */
export function categoryWritesEnabled() {
  return (
    primaryDevelopmentSqlSelected() &&
    process.env.PRODUCT_FLOW_CATEGORY_WRITES_ENABLED === "1" &&
    process.env.PRODUCT_FLOW_MULTILINGUAL_TITLES !== "1" &&
    process.env.CATALOG_MANAGEMENT_PREVIEW !== "true"
  );
}
