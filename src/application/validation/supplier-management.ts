import { z } from "zod";
import { authenticationMobileSchema } from "./authentication";
import { businessText } from "./business-text";
import { catalogManagementId } from "./catalog-management";
import { gridQueryFields } from "./grid-query";
import { localizedTitleFields } from "./localized-titles";
import { contactEmailSchema } from "./provisioning";

const expectedState = z
  .string()
  .regex(/^[A-Fa-f0-9]{64}$/)
  .transform((value) => value.toUpperCase());
const exactCode = z
  .string()
  .min(1)
  .max(60)
  .refine((value) => value === value.trim(), "inventory_code");
const metadata = {
  name: businessText.pipe(z.string().min(1).max(160)),
  contactName: z
    .string()
    .trim()
    .max(100)
    .transform((value) => value || null)
    .nullable()
    .optional(),
  phone: z
    .string()
    .trim()
    .pipe(z.union([z.literal("").transform(() => null), authenticationMobileSchema]))
    .nullable()
    .optional(),
  email: contactEmailSchema,
  ...localizedTitleFields,
};

/** Approved Supplier mutations. Omitted nullable metadata remains unchanged on edit; null clears it. */
export const supplierWriteSchemas = {
  createSupplier: z.strictObject({ ...metadata, code: exactCode }),
  editSupplier: z.strictObject({ ...metadata, id: catalogManagementId, expectedState }),
  archiveSupplier: z.strictObject({ id: catalogManagementId, expectedState }),
  restoreSupplier: z.strictObject({ id: catalogManagementId, expectedState }),
};

/** Current independent operation authority, in addition to Supplier and common catalog read. */
export const supplierWriteActions = {
  createSupplier: "catalog.suppliers.create",
  editSupplier: "catalog.suppliers.update",
  archiveSupplier: "catalog.suppliers.archive",
  restoreSupplier: "catalog.suppliers.restore",
} as const;

/** Validated Supplier operation discriminator. */
export type SupplierWriteOperation = keyof typeof supplierWriteSchemas;
/** Browser input before server validation. */
export type SupplierWriteInput<K extends SupplierWriteOperation> = z.input<
  (typeof supplierWriteSchemas)[K]
>;
/** Maximum UTF-8 bytes accepted by the strict mutation boundary. */
export const supplierRequestBytes = 4096;

/** Allowlisted, bounded Supplier management collection. */
export const supplierManagementQuery = z.strictObject({
  ...gridQueryFields,
  sortBy: z.enum(["name", "code", "active", "id"]).default("name"),
  active: z.enum(["true", "false"]).optional(),
});

/** Active-only Supplier reference selector with the shared bounded query contract. */
export const supplierLookupQuery = z.strictObject({
  ...gridQueryFields,
  kind: z.literal("suppliers"),
});
