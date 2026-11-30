import "server-only";

import { resolve } from "node:path";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Resolves the shared ignored synthetic order runtime directory. */
export function orderDataRoot() {
  return resolve(
    /* turbopackIgnore: true */ process.env.PRODUCT_FLOW_ORDER_DATA_DIR ?? "data/runtime/orders",
  );
}
