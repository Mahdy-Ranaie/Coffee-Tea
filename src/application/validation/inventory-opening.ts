import { z } from "zod";
import { asciiDigits } from "@/lib/decimal-text";
import { scaledDecimal } from "@/domain/services/order-arithmetic";
import { businessText } from "./business-text";
import { catalogManagementId } from "./catalog-management";
import { inventoryCost } from "./inventory-preview";

const quantity = z
  .string()
  .trim()
  .transform(asciiDigits)
  .pipe(z.string().regex(/^\d{1,13}(?:\.\d{1,3})?$/));
const evidence = {
  countedOn: z.iso.date(),
  evidence: businessText.pipe(z.string().min(1).max(240)),
};
const exactNumber = z
  .string()
  .min(1)
  .max(60)
  .refine((value) => value === value.trim());
/** Verified physical observations only. Existing zero may be explicit; new lot needs positive actual stock. Complete requires the owner's exhaustive attestation. */
export const inventoryOpeningSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("existing"),
    batchId: catalogManagementId,
    quantity,
    ...evidence,
  }),
  z
    .strictObject({
      kind: z.literal("new"),
      variantId: catalogManagementId,
      batchNumber: exactNumber,
      supplierId: catalogManagementId.nullable(),
      purchaseDate: z.iso.date().nullable(),
      receivedOn: z.iso.date(),
      expiresOn: z.iso.date().nullable(),
      cost: inventoryCost.transform((value) => value.toString()),
      quantity: quantity.refine((value) => scaledDecimal(value, 3) > 0n),
      ...evidence,
    })
    .refine((value) => value.expiresOn === null || value.expiresOn > value.receivedOn, {
      path: ["expiresOn"],
    }),
  z.strictObject({ kind: z.literal("complete"), complete: z.literal(true), ...evidence }),
]);
/** Input prior to server normalization. */
export type InventoryOpeningInput = z.input<typeof inventoryOpeningSchema>;
/** One independently authorized opening command with bounded receipt payload. */
export const inventoryOpeningAction = "inventory.batches.create" as const;
export const inventoryOpeningBytes = 4096;
