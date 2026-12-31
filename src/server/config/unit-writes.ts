import "server-only";
import { primaryDevelopmentSqlSelected } from "./isolated-sql-server";

/** Enables legacy Unit mutations only after their separately verified deployment. */
export function unitWritesEnabled() {
  return (
    primaryDevelopmentSqlSelected() &&
    process.env.PRODUCT_FLOW_UNIT_WRITES_ENABLED === "1" &&
    process.env.PRODUCT_FLOW_MULTILINGUAL_TITLES !== "1" &&
    process.env.CATALOG_MANAGEMENT_PREVIEW !== "true"
  );
}
