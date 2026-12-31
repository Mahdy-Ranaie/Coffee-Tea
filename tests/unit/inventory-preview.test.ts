import { expect, it } from "vitest";
import { createCatalogManagementPreview } from "@/features/catalog/catalog-management-preview";
import { catalogPreviewFixtures } from "@/features/catalog/catalog-preview-fixtures";
import { createInventoryPreview } from "@/features/catalog/inventory-preview";
import { inventoryPreviewFixtures } from "@/features/catalog/inventory-preview-fixtures";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const clock = () => "2026-12-15T12:00:00.000Z";
const catalog = () => createCatalogManagementPreview(catalogPreviewFixtures, "en");
const reason = " Fixture review ";
const opening = {
  variantId: 1,
  supplierId: 1,
  batchNumber: "NEW-LOT",
  receivedOn: "2026-12-15",
  expiresOn: null,
  cost: "120",
  quantity: "20",
  reason,
  expectedRevision: 0,
};
it("preserves supplier identifiers and provenance while archival closes new selection", async () => {
  const preview = createInventoryPreview(inventoryPreviewFixtures, catalog(), "en", 21, clock);
  const payload = {
    code: "ABC",
    name: " SUPPLIER ",
    contactName: " Sara Ali ",
    phone: " ",
    email: "Ops@EXAMPLE.TEST",
  };
  expect(preview.execute("createSupplier", payload).ok).toBe(true);
  expect(preview.execute("createSupplier", payload)).toMatchObject({
    fields: { code: ["supplier_duplicate"] },
  });
  expect(await preview.list("suppliers", { search: "abc", active: "true" })).toMatchObject({
    data: {
      total: 1,
      items: [
        {
          code: "ABC",
          name: "supplier",
          contactName: "Sara Ali",
          phone: null,
          email: "Ops@example.test",
        },
      ],
    },
  });
  expect(
    preview.execute("setSupplierActive", { id: 1, expectedRevision: 0, active: false }).ok,
  ).toBe(true);
  expect(preview.execute("openingStock", opening)).toMatchObject({
    code: "missing",
    fields: { supplierId: ["missing"] },
  });
  expect(await preview.list("batches", { search: "TEA-001-A" })).toMatchObject({
    data: { items: [{ supplierId: 1, supplier: "preview tea supplier" }] },
  });
  expect(
    preview.execute("setSupplierActive", { id: 1, expectedRevision: 1, active: true }).ok,
  ).toBe(true);
});

it("creates a batch and its opening posting together and rejects invalid quantities and stale edits", async () => {
  const preview = createInventoryPreview(inventoryPreviewFixtures, catalog(), "en", 21, clock);
  expect(preview.execute("openingStock", { ...opening, receivedOn: "2026-12-16" }).ok).toBe(false);
  expect(preview.execute("openingStock", { ...opening, quantity: "1.5" })).toMatchObject({
    fields: { quantity: ["inventory_unit_precision"] },
  });
  expect(
    preview.execute("openingStock", { ...opening, cost: "9223372036854775807" }),
  ).toMatchObject({ fields: { quantity: ["inventory_overflow"] } });
  expect(await preview.list("batches", { search: "NEW-LOT" })).toMatchObject({
    data: { total: 0 },
  });
  expect(preview.execute("openingStock", opening)).toEqual({ ok: true, data: { id: 4 } });
  expect(await preview.list("movements", { search: "new-lot" })).toMatchObject({
    data: {
      items: [
        {
          transactionId: 4,
          actorId: 21,
          kind: "opening",
          sellerId: null,
          quantity: "20",
          cost: "2400",
          reason: "fixture review",
          orderId: null,
        },
      ],
    },
  });
  expect(preview.execute("openingStock", { ...opening, batchNumber: "OTHER" })).toMatchObject({
    code: "conflict",
  });
});

it("requires reasoned, nonnegative adjustments and verifies expiry eligibility", async () => {
  const preview = createInventoryPreview(inventoryPreviewFixtures, catalog(), "en", 21, clock);
  const adjustment = {
    batchId: 3,
    sellerId: null,
    adjustment: "expiry" as const,
    quantity: "25",
    reason,
    expectedRevision: 0,
  };
  expect(preview.execute("adjustStock", { ...adjustment, reason: " " })).toMatchObject({
    fields: { reason: ["inventory_reason"] },
  });
  expect(preview.execute("adjustStock", { ...adjustment, quantity: "200" })).toMatchObject({
    fields: { quantity: ["inventory_insufficient"] },
  });
  expect(preview.execute("adjustStock", { ...adjustment, batchId: 1 })).toMatchObject({
    fields: { adjustment: ["inventory_not_expired"] },
  });
  expect(preview.execute("adjustStock", adjustment).ok).toBe(true);
  expect(await preview.list("stock", { variantId: "2" })).toMatchObject({
    data: { items: [{ remaining: "100", eligible: false }] },
  });
});

it("preserves existing allocations and rejects an overflowing adjustment atomically", async () => {
  const fixtures = structuredClone(inventoryPreviewFixtures);
  fixtures.postings.push({
    ...fixtures.postings[1],
    id: 4,
    transactionId: 4,
    sellerId: 1,
    allocationId: 1,
    quantity: "9999999999999.999",
  });
  const preview = createInventoryPreview(fixtures, catalog(), "en", 21, clock);
  const before = await preview.list("movements", { sortBy: "id" });
  expect(await preview.list("allocations", { variantId: "1" })).toMatchObject({
    data: { total: 1, items: [{ id: 1, remaining: "9999999999999.999" }] },
  });
  expect(
    preview.execute("adjustStock", {
      batchId: fixtures.postings[1].batchId,
      sellerId: 1,
      adjustment: "increase",
      quantity: "1",
      reason,
      expectedRevision: 0,
    }),
  ).toMatchObject({
    fields: { quantity: ["inventory_overflow"] },
  });
  expect(preview.revision()).toBe(0);
  expect(await preview.list("movements", { sortBy: "id" })).toEqual(before);
});
