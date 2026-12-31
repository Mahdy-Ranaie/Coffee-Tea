import type { CatalogManagementFixtures } from "./catalog-management-preview";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: CAT-UI-001 - Replace this temporary adapter with the approved /api/v1 catalog operation after API, authorization and persistence approval.
const titles = { titleFa: null, titleEn: null };
const product = { revision: 0, active: true, description: "", published: false, ...titles };

/** Synthetic catalog records for the development preview. */
export const catalogPreviewFixtures: CatalogManagementFixtures = {
  categories: [
    { id: 1, revision: 0, code: "tea", label: "tea", parentId: null, ...titles, titleFa: "چای" },
    { id: 2, revision: 0, code: "herbal", label: "herbal tea", parentId: 1, ...titles },
    {
      id: 3,
      revision: 0,
      code: "coffee",
      label: "coffee",
      parentId: null,
      ...titles,
      titleFa: "قهوه",
    },
  ],
  products: [
    {
      ...product,
      id: 1,
      categoryId: 1,
      name: "loose leaf tea",
      titleFa: "چای برگ",
      published: true,
    },
    { ...product, id: 2, categoryId: 3, name: "house coffee" },
    { ...product, id: 3, categoryId: 2, name: "herbal tea", active: false },
  ],
  variants: [
    {
      ...titles,
      id: 1,
      revision: 0,
      productId: 1,
      sku: "TEA-001",
      barcode: "000012",
      name: "loose leaf 100 g",
      active: true,
      baseUnitId: 1,
      sellingUnits: [
        { unitId: 1, baseFactor: 1 },
        { unitId: 2, baseFactor: 100 },
      ],
    },
    {
      ...titles,
      id: 2,
      revision: 0,
      productId: 2,
      sku: "COF-002",
      barcode: null,
      name: "coffee pack",
      active: true,
      baseUnitId: 1,
      sellingUnits: [{ unitId: 1, baseFactor: 1 }],
    },
  ],
  units: [
    { ...titles, id: 1, code: "g", label: "gram", maxDecimals: 0 },
    { ...titles, id: 2, code: "bag", label: "bag", maxDecimals: 0 },
    { ...titles, id: 3, code: "ml", label: "millilitre", maxDecimals: 2 },
  ],
  compatibleUnits: { 1: [2], 2: [1] },
  // TODO: PRICE-UI-001 - Replace this temporary adapter with the approved /api/v1 product price operation after API, authorization and persistence approval.
  priceLists: [
    { ...titles, id: 1, code: "retail", label: "retail", titleFa: "خرده‌فروشی" },
    { ...titles, id: 2, code: "wholesale", label: "wholesale" },
  ],
  customers: [{ ...titles, id: 1, code: "preview-customer", label: "preview customer" }],
  prices: [
    { id: 1, variantId: 1, unitId: 1, priceListId: 1, customerId: null, amount: "12000" },
    { id: 2, variantId: 1, unitId: 1, priceListId: null, customerId: 1, amount: "11000" },
  ],
  historicalUnitIds: [1],
  blockedProductArchiveIds: [1],
  blockedVariantArchiveIds: [1],
  lockedConversionIds: [1],
};
