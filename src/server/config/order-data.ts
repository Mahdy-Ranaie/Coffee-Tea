import "server-only";

import { resolve } from "node:path";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Resolves the synthetic order test workspace away from the retained archive. */
export function orderDataRoot() {
  return resolve(
    /* turbopackIgnore: true */ process.env.PRODUCT_FLOW_ORDER_DATA_DIR ?? ".cache/fixture-orders",
  );
}
