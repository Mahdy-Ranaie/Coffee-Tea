import { expect, it } from "vitest";
import { createCatalogManagementPreview } from "@/features/catalog/catalog-management-preview";
import { catalogPreviewFixtures } from "@/features/catalog/catalog-preview-fixtures";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
it("preserves exact unit codes, normalizes labels and protects referenced units", async () => {
  const preview = createCatalogManagementPreview(catalogPreviewFixtures, "en");
  const data = { code: "KG", label: " KILO ", maxDecimals: 3, titleEn: " KILO " };
  expect(preview.execute("createUnit", { ...data, code: " KG" })).toMatchObject({
    fields: { code: ["invalid_unit_code"] },
  });
  expect(preview.execute("createUnit", { ...data, maxDecimals: 4 }).ok).toBe(false);
  const created = preview.execute("createUnit", data);
  if (!created.ok) throw new Error("Expected unit creation");
  const { id } = created.data;
  expect(preview.execute("createUnit", data)).toMatchObject({ ok: false, code: "conflict" });
  expect(await preview.list("units", { search: "KILO", maxDecimals: "3" })).toMatchObject({
    ok: true,
    data: { total: 1, items: [{ id, code: "KG", label: "kilo", titleEn: "kilo" }] },
  });
  expect(
    preview.execute("editUnit", {
      id,
      expectedRevision: 0,
      label: "kilo",
      maxDecimals: 3,
      titleEn: "",
    }).ok,
  ).toBe(true);
  expect(preview.unit(id)).toMatchObject({ ok: true, data: { titleEn: null } });
  expect(preview.execute("removeUnit", { id, expectedRevision: 0 })).toMatchObject({
    code: "conflict",
  });
  expect(preview.execute("removeUnit", { id, expectedRevision: 1 }).ok).toBe(true);
  expect(preview.execute("removeUnit", { id: 1, expectedRevision: 0 })).toMatchObject({
    code: "blocked",
  });
  expect(
    preview.execute("editUnit", { id: 1, expectedRevision: 0, label: "gram", maxDecimals: 1 }),
  ).toMatchObject({ code: "blocked" });
  expect(preview.execute("createUnit", data)).toMatchObject({ ok: true, data: { id: id + 1 } });
});

it("enforces scoped price uniqueness and keeps all SQL bigint values exact", async () => {
  const preview = createCatalogManagementPreview(catalogPreviewFixtures, "en");
  const price = {
    variantId: 1,
    unitId: 1,
    priceListId: 2,
    customerId: null,
    amount: "9223372036854775807",
  };
  for (const amount of ["9223372036854775808", "-1", "1.5", "1e2"]) {
    expect(preview.execute("createPrice", { ...price, amount })).toMatchObject({
      fields: { amount: ["invalid_price_amount"] },
    });
  }
  expect(preview.execute("createPrice", { ...price, customerId: 1 })).toMatchObject({
    fields: { scope: ["exclusive_price_scope"] },
  });
  expect(preview.execute("createPrice", { ...price, priceListId: null })).toMatchObject({
    fields: { scope: ["exclusive_price_scope"] },
  });
  expect(preview.execute("createPrice", { ...price, unitId: 3 })).toMatchObject({
    fields: { unitId: ["price_unit_incompatible"] },
  });
  expect(preview.execute("createPrice", { ...price, priceListId: 1 })).toMatchObject({
    code: "conflict",
  });
  const created = preview.execute("createPrice", price);
  if (!created.ok) throw new Error("Expected scoped price creation");
  const { id } = created.data;
  expect(
    await preview.list("prices", { scope: "list", sortBy: "amount", sortOrder: "desc" }),
  ).toMatchObject({
    data: { total: 2, items: [{ amount: price.amount }, { amount: "12000" }] },
  });
  expect(
    await preview.list("prices", { scope: "customer", variantId: "1", search: "TEA-001" }),
  ).toMatchObject({ data: { total: 1 } });
  expect(preview.execute("editPrice", { id, expectedRevision: 0, amount: "000" }).ok).toBe(true);
  expect(preview.execute("removePrice", { id, expectedRevision: 0 })).toMatchObject({
    code: "conflict",
  });
  expect(preview.execute("removePrice", { id, expectedRevision: 1 }).ok).toBe(true);
  expect(await preview.list("prices", { scope: "customer" })).toMatchObject({ data: { total: 1 } });
});
