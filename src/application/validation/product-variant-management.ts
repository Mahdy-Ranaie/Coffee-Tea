/** @module catalog-management */
import { z } from "zod";
import { businessText } from "./business-text";
import { catalogManagementCommands, catalogManagementId } from "./catalog-management";

/** Approved maximum normalized description and wire request sizes. */
export const productDescriptionLimit = 16000;
export const productRequestBytes = 128 * 1024;
export const variantRequestBytes = 64 * 1024;

const expectedState = z
  .string()
  .regex(/^[A-Fa-f0-9]{64}$/)
  .transform((value) => value.toUpperCase());
const description = businessText.pipe(z.string().max(productDescriptionLimit));
const name = businessText.pipe(z.string().min(1).max(160));
const barcode = z
  .union([
    z.literal("").transform(() => null),
    z
      .string()
      .min(1)
      .max(100)
      .refine((value) => value === value.trim()),
    z.null(),
  ])
  .optional();

/** Maximum selling relations, including the implicit base relation. */
export const variantSellingUnitLimit = 100;
const sellingUnits = z
  .array(z.strictObject({ unitId: catalogManagementId, baseFactor: catalogManagementId }))
  .min(1)
  .max(variantSellingUnitLimit);
const conversionFields = { baseUnitId: catalogManagementId, sellingUnits };
/** Requires exactly one factor-one base relation and a unique selling Unit set. */
function validConversionSet(input: {
  baseUnitId: number;
  sellingUnits: z.output<typeof sellingUnits>;
}) {
  return (
    new Set(input.sellingUnits.map((row) => row.unitId)).size === input.sellingUnits.length &&
    input.sellingUnits.some((row) => row.unitId === input.baseUnitId && row.baseFactor === 1)
  );
}
const conversionRule = { path: ["sellingUnits"], message: "invalid_base_or_duplicate_unit" };
/** Canonicalizes a validated desired set for the SQL parameter and bound request digest. */
export function canonicalVariantConversions(rows: z.output<typeof sellingUnits>) {
  return JSON.stringify([...rows].sort((a, b) => a.unitId - b.unitId));
}
const lifecycleState = z.strictObject({ id: catalogManagementId, expectedState });

/** Approved guarded catalog operations, including explicitly confirmed lifecycle commands. */
export const productVariantWriteSchemas = {
  createProduct: catalogManagementCommands.createProduct
    .omit({ titleFa: true, titleEn: true })
    .extend({ description }),
  editProduct: catalogManagementCommands.editProduct
    .omit({ titleFa: true, titleEn: true, expectedRevision: true })
    .extend({ description: description.optional(), expectedState }),
  setProductPublished: z.strictObject({
    id: catalogManagementId,
    published: z.boolean(),
    expectedState,
  }),
  editVariant: z.strictObject({ id: catalogManagementId, name, barcode, expectedState }),
  createVariant: z
    .strictObject({
      productId: catalogManagementId,
      sku: z
        .string()
        .min(1)
        .max(100)
        .refine((value) => value === value.trim()),
      name,
      barcode,
      ...conversionFields,
    })
    .refine(validConversionSet, conversionRule),
  editVariantUnits: z
    .strictObject({ id: catalogManagementId, expectedState, ...conversionFields })
    .refine(validConversionSet, conversionRule),
  archiveProduct: lifecycleState,
  restoreProduct: lifecycleState,
  archiveVariant: lifecycleState,
  restoreVariant: lifecycleState,
};

/** Independent guarded actions for the implemented slice only. */
export const productVariantWriteActions = {
  createProduct: "catalog.products.create",
  editProduct: "catalog.products.update",
  setProductPublished: "catalog.products.publish",
  editVariant: "catalog.variants.update",
  createVariant: "catalog.variants.create",
  editVariantUnits: "catalog.variants.units.update",
  archiveProduct: "catalog.products.archive",
  restoreProduct: "catalog.products.restore",
  archiveVariant: "catalog.variants.archive",
  restoreVariant: "catalog.variants.restore",
} as const;

/**
 * Identifies archive and restore operations independently of metadata and publication.
 * @serviceId product-lifecycle-001
 */
export function isProductLifecycleOperation(operation: ProductVariantWriteOperation | undefined) {
  return operation === "archiveProduct" || operation === "restoreProduct";
}

/**
 * Identifies Variant lifecycle operations independently of metadata and selling Unit edits.
 * @serviceId variant-lifecycle-001
 */
export function isVariantLifecycleOperation(operation: ProductVariantWriteOperation | undefined) {
  return operation === "archiveVariant" || operation === "restoreVariant";
}

/** Discriminator for the currently implemented operations. */
export type ProductVariantWriteOperation = keyof typeof productVariantWriteSchemas;
/** Browser input before server validation and normalization. */
export type ProductVariantWriteInput<K extends ProductVariantWriteOperation> = z.input<
  (typeof productVariantWriteSchemas)[K]
>;
