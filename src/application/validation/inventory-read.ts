import { z } from "zod";
import { gridQueryFields } from "./grid-query";
import type { InventoryReadView } from "@/application/dto/inventory-read";

/** Allows stable sorts independent of sensitive cost/ownership fields. */
export const inventoryReadQuery = z.strictObject({
  ...gridQueryFields,
  sortBy: z.enum(["id", "sku"]).default("id"),
  variantId: z
    .string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.number().int().max(2147483647))
    .optional(),
});
/** Validated server paging, sorting, search and Variant filter. */
export type InventoryReadQuery = z.output<typeof inventoryReadQuery>;

/** Checks the trusted collection name before constructing a repository request. */
export function isInventoryReadView(value: string): value is InventoryReadView {
  return (
    value === "stock" || value === "batches" || value === "allocations" || value === "movements"
  );
}
