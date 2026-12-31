import { z } from "zod";
import { businessText } from "./business-text";
import { gridQueryFields } from "./grid-query";
import { localizedTitleFields } from "./localized-titles";

export const catalogManagementId = z.number().int().min(1).max(2147483647);
/** Parses the canonical positive SQL INT used in catalog URL parameters. */
export const catalogManagementRouteId = z
  .string()
  .regex(/^[1-9][0-9]*$/)
  .transform(Number)
  .pipe(catalogManagementId);
const routeId = catalogManagementRouteId;
const revision = z.number().int().nonnegative();
const name = businessText.pipe(z.string().min(1).max(160));
const identifier = (length: number) =>
  z
    .string()
    .min(1)
    .max(length)
    .refine((value) => value === value.trim());

export const categorySorts = ["label", "code", "id"] as const;
export const managementProductSorts = ["name", "category", "active", "published", "id"] as const;
export const managementVariantSorts = ["name", "sku", "product", "active", "id"] as const;
export const unitSorts = ["label", "code", "maxDecimals", "id"] as const;
export const productPriceSorts = ["variant", "unit", "scope", "amount", "id"] as const;
const boolFilter = z.enum(["true", "false"]).optional();

/** Strict wire queries for the bounded management grids. */
export const catalogManagementQueries = {
  categories: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(categorySorts).default("label"),
    categoryId: routeId.optional(),
    parent: z.union([z.literal("root"), routeId]).optional(),
  }),
  products: z
    .strictObject({
      ...gridQueryFields,
      sortBy: z.enum(managementProductSorts).default("name"),
      categoryId: routeId.optional(),
      categoryScope: z.enum(["direct", "descendants"]).optional(),
      active: boolFilter,
      published: boolFilter,
    })
    .refine((value) => value.categoryScope === undefined || value.categoryId !== undefined, {
      path: ["categoryScope"],
      message: "category_required",
    }),
  variants: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(managementVariantSorts).default("name"),
    productId: routeId.optional(),
    baseUnitId: routeId.optional(),
    active: boolFilter,
  }),
  units: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(unitSorts).default("label"),
    maxDecimals: z.enum(["0", "1", "2", "3"]).optional(),
  }),
  prices: z.strictObject({
    ...gridQueryFields,
    sortBy: z.enum(productPriceSorts).default("variant"),
    variantId: routeId.optional(),
    scope: z.enum(["list", "customer"]).optional(),
  }),
};

/** Bounded catalog reference selectors, including independently scoped Price targets. */
export const catalogManagementLookupQuery = z.strictObject({
  ...gridQueryFields,
  kind: z.enum(["categories", "products", "variants", "units", "priceLists", "customers"]),
});

const categoryFields = {
  label: businessText.pipe(z.string().min(1).max(100)),
  ...localizedTitleFields,
};
const productFields = {
  categoryId: catalogManagementId,
  name,
  description: businessText,
  ...localizedTitleFields,
};
const sellingUnits = z
  .array(
    z.strictObject({
      unitId: catalogManagementId,
      baseFactor: catalogManagementId,
    }),
  )
  .min(1);
const variantFields = {
  name,
  barcode: z.union([z.literal("").transform(() => null), identifier(100), z.null()]).optional(),
  baseUnitId: catalogManagementId,
  sellingUnits,
  ...localizedTitleFields,
};
function validSellingUnits(input: {
  baseUnitId: number;
  sellingUnits: z.output<typeof sellingUnits>;
}) {
  return (
    new Set(input.sellingUnits.map(({ unitId }) => unitId)).size === input.sellingUnits.length &&
    input.sellingUnits.some(
      ({ unitId, baseFactor }) => unitId === input.baseUnitId && baseFactor === 1,
    )
  );
}
const edit = { id: catalogManagementId, expectedRevision: revision };
const unitFields = {
  label: categoryFields.label,
  maxDecimals: z.number().int().min(0).max(3),
  ...localizedTitleFields,
};
/** Whole-rial amount, normalized before the signed BIGINT range check. */
export const priceAmount = z
  .string()
  .trim()
  .regex(/^[0-9]+$/, "invalid_price_amount")
  .transform((value) => value.replace(/^0+(?=[0-9])/, ""))
  .pipe(z.string().max(19, "invalid_price_amount"))
  .refine((value) => BigInt(value) <= 9223372036854775807n, "invalid_price_amount");
const priceFields = {
  variantId: catalogManagementId,
  unitId: catalogManagementId,
  amount: priceAmount,
};
const toggle = z.strictObject({ ...edit, value: z.boolean() });
/** Confirmed operation payloads shared by preview handlers and the future server boundary. */
export const catalogManagementCommands = {
  createUnit: z.strictObject({
    ...unitFields,
    code: z
      .string()
      .refine(
        (value) => value.length >= 1 && value.length <= 24 && value === value.trim(),
        "invalid_unit_code",
      ),
  }),
  editUnit: z.strictObject({ ...edit, ...unitFields }),
  removeUnit: z.strictObject(edit),
  createPrice: z
    .strictObject({
      ...priceFields,
      priceListId: catalogManagementId.nullable(),
      customerId: catalogManagementId.nullable(),
    })
    .refine(({ priceListId, customerId }) => (priceListId === null) !== (customerId === null), {
      path: ["scope"],
      message: "exclusive_price_scope",
    }),
  editPrice: z.strictObject({ ...edit, amount: priceAmount }),
  removePrice: z.strictObject(edit),
  createCategory: z.strictObject({
    code: z.string().regex(/^[a-z0-9-]{1,60}$/),
    parentId: catalogManagementId.nullable(),
    ...categoryFields,
  }),
  editCategory: z.strictObject({ ...edit, ...categoryFields }),
  moveCategory: z.strictObject({
    ...edit,
    parentId: catalogManagementId.nullable(),
    expectedParentId: catalogManagementId.nullable(),
  }),
  createProduct: z.strictObject(productFields),
  editProduct: z.strictObject({ ...edit, ...productFields }),
  setProductActive: toggle,
  setProductPublished: toggle,
  createVariant: z
    .strictObject({
      productId: catalogManagementId,
      sku: identifier(100),
      ...variantFields,
    })
    .refine(validSellingUnits, {
      path: ["sellingUnits"],
      message: "invalid_base_or_duplicate_unit",
    }),
  editVariant: z.strictObject({ ...edit, ...variantFields }).refine(validSellingUnits, {
    path: ["sellingUnits"],
    message: "invalid_base_or_duplicate_unit",
  }),
  setVariantActive: toggle,
};
