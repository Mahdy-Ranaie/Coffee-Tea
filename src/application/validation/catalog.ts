import { z } from "zod";
import type { CatalogQuery } from "@/application/dto/catalog";
import { productSorts } from "@/application/dto/orders";
import { businessText } from "./business-text";
import { gridQueryFields } from "./grid-query";
import { asciiDigits } from "@/lib/decimal-text";

const amount = z
  .string()
  .trim()
  .transform(asciiDigits)
  .pipe(z.string().regex(/^\d{1,15}$/));
const filters = {
  ...gridQueryFields,
  sortBy: z.enum(productSorts).default("name"),
  "filter.category": z
    .string()
    .regex(/^[a-z0-9-]{1,60}$/)
    .optional(),
  "filter.categoryScope": z.enum(["direct", "descendants"]).optional(),
  "filter.variant": businessText.pipe(z.string().min(1).max(80)).optional(),
  "filter.availability": z.enum(["available", "unavailable"]).optional(),
  "filter.minPrice": amount.optional(),
  "filter.maxPrice": amount.optional(),
};

/** Validates customer IDs before looking up a seller's pricing context. */
export const catalogCustomerId = z
  .string()
  .regex(/^[1-9][0-9]{0,8}$/)
  .transform(Number);

/** Validates bounded public catalog queries and their price ranges. */
export const publicCatalogSchema = z
  .strictObject(filters)
  .refine(
    ({ "filter.minPrice": min, "filter.maxPrice": max }) =>
      !min || !max || BigInt(min) <= BigInt(max),
    { path: ["filter.maxPrice"], message: "invalid_range" },
  );

/** Adds the required customer context and allowlisted audience for a seller query. */
export const sellerCatalogSchema = publicCatalogSchema.safeExtend({
  customerId: catalogCustomerId,
  mode: z.enum(["selection", "presentation"]),
});

/** Translates validated wire keys to the shared repository query contract. */
export function toCatalogQuery(input: z.output<typeof publicCatalogSchema>): CatalogQuery {
  return {
    page: input.page,
    pageSize: input.pageSize,
    search: asciiDigits(input.search),
    titleSearch: input.search,
    sortBy: input.sortBy,
    sortOrder: input.sortOrder,
    filters: {
      category: input["filter.category"],
      categoryScope: input["filter.categoryScope"],
      variant: input["filter.variant"],
      availability: input["filter.availability"],
      minPrice: input["filter.minPrice"],
      maxPrice: input["filter.maxPrice"],
    },
  };
}
