import "server-only";

import { isolatedSqlSelected } from "./isolated-sql-server";

/** Allows optional account fields and restoration only after the additive package is deployed. */
export function accountExtensionsEnabled(): boolean {
  return isolatedSqlSelected() && process.env.PRODUCT_FLOW_ACCOUNT_EXTENSIONS_ENABLED === "true";
}
