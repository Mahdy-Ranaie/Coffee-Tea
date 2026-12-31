import { z } from "zod";
import { asciiDigits } from "@/lib/decimal-text";
import { scaledDecimal } from "@/domain/services/order-arithmetic";
import { businessText } from "./business-text";
import { catalogManagementId } from "./catalog-management";
import { authenticationMobileSchema } from "./authentication";
import { contactEmailSchema } from "./provisioning";
import { gridQueryFields } from "./grid-query";

const id = catalogManagementId;
const revision = z.number().int().nonnegative();
const exactCode = z
  .string()
  .min(1)
  .max(60)
  .refine((value) => value === value.trim(), "inventory_code");
const reason = businessText.pipe(
  z.string().min(1, "inventory_reason").max(240, "inventory_reason"),
);
const location = id.nullable();
const contact = {
  name: businessText.pipe(z.string().min(1).max(160)),
  contactName: z
    .string()
    .trim()
    .max(100)
    .transform((value) => value || null),
  phone: z
    .string()
    .trim()
    .pipe(z.union([z.literal("").transform(() => null), authenticationMobileSchema])),
  email: contactEmailSchema,
};

/** Approved three-decimal base-unit input within SQL DECIMAL(19,6) integer capacity. */
export const inventoryQuantity = z
  .string()
  .trim()
  .transform(asciiDigits)
  .pipe(z.string().regex(/^\d{1,13}(?:\.\d{1,3})?$/, "inventory_quantity"))
  .transform((value) => scaledDecimal(value, 3))
  .refine((value) => value > 0n, "inventory_quantity");

/** Exact nonnegative integer IRR compatible with SQL BIGINT. */
export const inventoryCost = z
  .string()
  .trim()
  .transform(asciiDigits)
  .pipe(z.string().regex(/^\d{1,19}$/, "inventory_cost"))
  .transform(BigInt)
  .refine((value) => value <= 9223372036854775807n, "inventory_cost");

/** Strict payloads. Scope and revision fields are validated independently of presentation. */
export const inventoryPreviewCommands = {
  createSupplier: z.strictObject({ ...contact, code: exactCode }),
  editSupplier: z.strictObject({ ...contact, id, expectedRevision: revision }),
  setSupplierActive: z.strictObject({ id, expectedRevision: revision, active: z.boolean() }),
  openingStock: z
    .strictObject({
      expectedRevision: revision,
      variantId: id,
      supplierId: id.nullable(),
      batchNumber: exactCode,
      receivedOn: z.iso.date(),
      expiresOn: z.iso.date().nullable(),
      cost: inventoryCost,
      quantity: inventoryQuantity,
      reason,
    })
    .refine(({ receivedOn, expiresOn }) => expiresOn === null || expiresOn > receivedOn, {
      path: ["expiresOn"],
      message: "inventory_dates",
    }),
  adjustStock: z.strictObject({
    expectedRevision: revision,
    batchId: id,
    sellerId: location,
    quantity: inventoryQuantity,
    reason,
    adjustment: z.enum(["increase", "decrease", "damage", "expiry"]),
  }),
};

/** Fixed movement kinds for the fixture journal and its UI filter. */
export const inventoryMovementKinds = [
  "opening",
  "increase",
  "decrease",
  "damage",
  "expiry",
  "transfer",
  "sale",
] as const;
const variantFilter = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(id);
/** Allowlists for stock, supplier and reference reads in the preview. */
export const inventoryPreviewQueries = {
  suppliers: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(["name", "code", "active", "id"]).default("name"),
    active: z.enum(["true", "false"]).optional(),
  }),
  stock: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(["variant", "received", "remaining", "id"]).default("variant"),
    variantId: variantFilter.optional(),
    location: z.enum(["central", "seller"]).optional(),
  }),
  batches: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(["received", "variant", "id"]).default("received"),
    variantId: variantFilter.optional(),
  }),
  allocations: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(["seller", "variant", "remaining", "id"]).default("seller"),
    variantId: variantFilter.optional(),
  }),
  movements: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(["occurred", "variant", "quantity", "id"]).default("occurred"),
    variantId: variantFilter.optional(),
    kind: z.enum(inventoryMovementKinds).optional(),
  }),
};
