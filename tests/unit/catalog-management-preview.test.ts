import { catalogPreviewAllowed } from "@/features/catalog/catalog-preview-access";
import { catalogPreviewFixtures } from "@/features/catalog/catalog-preview-fixtures";
import { expect, it } from "vitest";
import {
  createCatalogManagementPreview,
  type CatalogManagementFixtures,
} from "@/features/catalog/catalog-management-preview";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const titles = { titleFa: null, titleEn: null };
const fixture: CatalogManagementFixtures = {
  categories: [{ id: 1, revision: 0, code: "tea", label: "Tea", parentId: null, ...titles }],
  products: [],
  variants: [],
  units: [{ id: 1, code: "g", label: "gram", maxDecimals: 0, ...titles }],
  compatibleUnits: {},
};

it("rejects cyclic moves and preserves bilingual patches across confirmed product edits", async () => {
  const preview = createCatalogManagementPreview(fixture, "en");
  expect(
    preview.execute("createCategory", { code: "herbal", label: " Herbal ", parentId: 1 }),
  ).toEqual({ ok: true, data: { id: 2 } });
  expect(
    preview.execute("moveCategory", {
      id: 1,
      expectedRevision: 0,
      expectedParentId: null,
      parentId: 2,
    }),
  ).toMatchObject({ ok: false, code: "invalid" });
  expect(
    preview.execute("createProduct", {
      categoryId: 2,
      name: " Green Tea ",
      description: "",
      titleEn: " MATCHA ",
    }),
  ).toEqual({ ok: true, data: { id: 1 } });
  expect(
    preview.execute("editProduct", {
      id: 1,
      expectedRevision: 0,
      categoryId: 2,
      name: "Green Tea",
      description: "",
    }),
  ).toMatchObject({ ok: true });
  expect(
    preview.execute("editProduct", {
      id: 1,
      expectedRevision: 0,
      categoryId: 2,
      name: "Green Tea",
      description: "",
    }),
  ).toMatchObject({ ok: false, code: "conflict" });
  expect(
    await preview.list("products", {
      categoryId: "1",
      categoryScope: "descendants",
      search: "MATCHA",
    }),
  ).toMatchObject({
    ok: true,
    data: { total: 1, items: [{ id: 1, name: "green tea", titleEn: "matcha" }] },
  });
  expect(await preview.list("products", { categoryId: "1" })).toMatchObject({
    ok: true,
    data: { total: 0 },
  });
  expect(await preview.list("products", { categoryScope: "descendants" })).toMatchObject({
    ok: false,
    code: "invalid",
  });
});

it("validates conversion and exact SKU", () => {
  const preview = createCatalogManagementPreview(fixture, "en");
  preview.execute("createProduct", { categoryId: 1, name: "Tea", description: "" });
  const variant = {
    productId: 1,
    sku: "TA-001",
    name: "100g",
    baseUnitId: 1,
    sellingUnits: [{ unitId: 1, baseFactor: 1 }],
  };
  expect(
    preview.execute("createVariant", {
      ...variant,
      sellingUnits: [{ unitId: 1, baseFactor: 0.5 }],
    }),
  ).toMatchObject({ ok: false, code: "invalid" });
  expect(preview.execute("createVariant", variant)).toMatchObject({ ok: true });
  expect(preview.execute("createVariant", variant)).toMatchObject({ ok: false, code: "conflict" });
  expect(preview.variant(1)).toMatchObject({ ok: true, data: { sku: "TA-001" } });
  expect(createCatalogManagementPreview(fixture, "en").product(1)).toMatchObject({
    ok: false,
    code: "missing",
  });
});

it("keeps product and SKU immutable and offers only compatible units while protecting stock and history", async () => {
  const preview = createCatalogManagementPreview(catalogPreviewFixtures, "en");
  expect(await preview.lookup("units", "", 1, undefined, 1)).toMatchObject({
    ok: true,
    data: { total: 2, items: [{ id: 2 }, { id: 1 }] },
  });
  const patch = {
    id: 1,
    expectedRevision: 0,
    name: "Revised",
    baseUnitId: 1,
    sellingUnits: [
      { unitId: 1, baseFactor: 1 },
      { unitId: 2, baseFactor: 100 },
    ],
  };
  const changedProduct = { ...patch, productId: 2 };
  const changedSku = { ...patch, sku: "REPLACEMENT" };
  expect(preview.execute("editVariant", changedProduct)).toMatchObject({
    ok: false,
    code: "invalid",
  });
  expect(preview.execute("editVariant", changedSku)).toMatchObject({ ok: false, code: "invalid" });
  expect(
    preview.execute("editVariant", { ...patch, sellingUnits: [{ unitId: 1, baseFactor: 1 }] }),
  ).toMatchObject({ ok: false, code: "blocked" });
  expect(
    preview.execute("setProductActive", { id: 1, expectedRevision: 0, value: false }),
  ).toMatchObject({ ok: false, code: "blocked" });
  expect(preview.execute("editVariant", patch)).toMatchObject({ ok: true });
  expect(preview.variant(1)).toMatchObject({
    ok: true,
    data: { productId: 1, sku: "TEA-001", name: "revised" },
  });
});

it("admits only development Super Admin or currently authorized explicitly approved Admin", () => {
  const root = { id: 1, isSuperAdmin: true };
  const admin = { id: 1002, isSuperAdmin: false };
  expect(catalogPreviewAllowed("production", "true", "1002", root, true)).toBe(false);
  expect(catalogPreviewAllowed("development", undefined, "1002", root, true)).toBe(false);
  expect(catalogPreviewAllowed("development", "true", undefined, root, false)).toBe(true);
  expect(catalogPreviewAllowed("development", "true", undefined, admin, true)).toBe(false);
  expect(catalogPreviewAllowed("development", "true", "1002", admin, false)).toBe(false);
  expect(catalogPreviewAllowed("development", "true", "1002", admin, true)).toBe(true);
  expect(
    catalogPreviewAllowed("development", "true", "9", { id: 9, isSuperAdmin: false }, true),
  ).toBe(false);
});
