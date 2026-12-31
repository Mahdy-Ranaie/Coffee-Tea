import { z } from "zod";
import { catalogManagementCommands } from "./catalog-management";

const expectedState = z
  .string()
  .regex(/^[A-Fa-f0-9]{64}$/)
  .transform((value) => value.toUpperCase());

/** Approved Price commands preserve identity and require a current server-issued state for edits and removal. */
export const priceWriteSchemas = {
  createPrice: catalogManagementCommands.createPrice,
  editPrice: catalogManagementCommands.editPrice
    .omit({ expectedRevision: true })
    .extend({ expectedState }),
  removePrice: catalogManagementCommands.removePrice
    .omit({ expectedRevision: true })
    .extend({ expectedState }),
};

/** Independent staff actions, additionally restricted by the persisted Price scope. */
export const priceWriteActions = {
  createPrice: "catalog.prices.create",
  editPrice: "catalog.prices.update",
  removePrice: "catalog.prices.remove",
} as const;

/** Approved Price mutation discriminator. */
export type PriceWriteOperation = keyof typeof priceWriteSchemas;
/** Browser command before validation, with exact decimal-string amounts. */
export type PriceWriteInput<K extends PriceWriteOperation> = z.input<(typeof priceWriteSchemas)[K]>;
/** Maximum UTF-8 bytes accepted by the strict Price JSON boundary. */
export const priceRequestBytes = 4096;
