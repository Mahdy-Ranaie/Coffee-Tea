import { z } from "zod";
import { inventoryQuantity } from "./inventory-preview";
import { businessText } from "./business-text";
import { catalogManagementId } from "./catalog-management";
import {
  inventoryAdjustmentKinds,
  projectInventoryAdjustment,
} from "@/domain/services/inventory-adjustment";
/** Normalized exact positive correction magnitude in base units. */
export const inventoryAdjustmentQuantity = inventoryQuantity.transform(
  (milli) => String(milli / 1000n) + "." + String(milli % 1000n).padStart(3, "0"),
);
const fields = {
  batchId: catalogManagementId,
  kind: z.enum(inventoryAdjustmentKinds),
  quantity: inventoryAdjustmentQuantity,
  reason: businessText.pipe(z.string().min(1).max(240)),
  expectedBalance: z.string().regex(/^\d{1,13}(?:\.\d{1,6})?$/),
  expectedVersion: z
    .string()
    .regex(/^\d{1,19}$/)
    .refine((v) => /^\d{1,19}$/.test(v) && BigInt(v) <= 9223372036854775807n),
  verifiedCorrection: z.boolean(),
};
/** Strict single-location correction with expected balance/version, reason and explicit verified-increase attestation. Actual precision and stock eligibility are enforced in SQL. */
export const inventoryAdjustmentSchema = z
  .discriminatedUnion("location", [
    z.strictObject({ ...fields, location: z.literal("central") }),
    z.strictObject({ ...fields, location: z.literal("seller"), allocationId: catalogManagementId }),
  ])
  .superRefine((data, ctx) => {
    if ((data.kind === "increase") !== data.verifiedCorrection)
      ctx.addIssue({
        code: "custom",
        path: ["verifiedCorrection"],
        message: "verified_correction_required",
      });
    if (projectInventoryAdjustment(data.expectedBalance, data.quantity, data.kind, 6) === null)
      ctx.addIssue({ code: "custom", path: ["quantity"], message: "inventory_quantity" });
  });
/** Strict browser payload for one actual batch and location. */
export type InventoryAdjustmentInput = z.input<typeof inventoryAdjustmentSchema>;
/** Independent trusted action for a verified management correction. */
export const inventoryAdjustmentAction = "inventory.adjustments.create" as const;
/** Maximum JSON request size in bytes for one correction. */
export const inventoryAdjustmentBytes = 4096;
