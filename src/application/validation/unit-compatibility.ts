import { z } from "zod";
import { catalogManagementRouteId } from "./catalog-management";
import { gridQueryFields } from "./grid-query";

/** Supported sorts for an authorized directed-pair collection. */
export const unitCompatibilitySorts = ["base", "selling"] as const;

/** Strict bounded read query for the existing directed compatibility rows. */
export const unitCompatibilityQuery = z.strictObject({
  ...gridQueryFields,
  sortBy: z.enum(unitCompatibilitySorts).default("base"),
  baseUnitId: catalogManagementRouteId.optional(),
  sellingUnitId: catalogManagementRouteId.optional(),
});
