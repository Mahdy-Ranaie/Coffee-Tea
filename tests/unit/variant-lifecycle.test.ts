import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import {
  productVariantWriteSchemas,
  type ProductVariantWriteOperation,
} from "@/application/validation/product-variant-management";
import { catalogPreviewMessages } from "@/features/catalog/catalog-preview-messages";
import { CatalogLifecycleControls } from "@/features/catalog/catalog-management-detail";
import type { CatalogManagementDetails } from "@/application/dto/catalog-management";
import type { OrderCatalog, OrderState } from "@/application/interfaces/order-repository";
import { deductFifo } from "@/application/services/order-stock";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const { granted } = vi.hoisted(() => ({ granted: [] as ProductVariantWriteOperation[] }));
vi.mock("@/features/catalog/catalog-preview-provider", () => ({
  useCatalogPreview: () => ({
    labels: catalogPreviewMessages("en"),
    productVariantWrites: granted,
    mode: "live",
    locale: "en",
    refresh: vi.fn(),
  }),
}));
const root = "docs/migrations/drafts/",
  name = "VARIANT-LIFECYCLE-001";
const bytes = readFileSync(root + name + ".manifest.json"),
  manifest = JSON.parse(bytes.toString("utf8"));
const sql = readFileSync(root + name + ".sql", "utf8"),
  verify = readFileSync(root + name + ".owner-verify.sql", "utf8");
const definitions = [...sql.matchAll(/EXEC sys\.sp_executesql N'((?:''|[^'])*)';/gs)].map((m) =>
  m[1].replaceAll("''", "'"),
);
const proc = (name: string) => definitions.find((d) => d.includes("PROCEDURE guarded." + name))!;
const archive = proc("ArchiveVariant"),
  restore = proc("RestoreVariant");

it("pins the independent Variant stage to the exact Product dependency and preserves existing schema and receipt sets", () => {
  const predecessor = readFileSync(root + "PRODUCT-LIFECYCLE-001.manifest.json"),
    prior = JSON.parse(predecessor.toString("utf8"));
  expect(manifest.dependency.productLifecycleManifestSha256).toBe(
    createHash("sha256").update(predecessor).digest("hex"),
  );
  expect(manifest.priorModuleHashes).toEqual(prior.postModuleHashes);
  expect(manifest.receiptConstraint.before).toEqual(prior.receiptProcedureIds);
  expect(manifest.receiptProcedureIds).toEqual([...prior.receiptProcedureIds, 51, 52]);
  expect(manifest.newTables).toEqual([]);
  expect(manifest.newColumns).toEqual([]);
  expect(manifest.restrictedGrants).toEqual({ pre: 127, post: 129 });
  const hash = createHash("sha256").update(bytes).digest("hex");
  expect(sql).toContain(hash);
  expect(verify).toContain(hash);
  for (const [module, expected] of Object.entries(manifest.postModuleHashes)) {
    const definition = proc(module);
    if (!definition) {
      expect(expected).toBe(manifest.priorModuleHashes[module]);
      continue;
    }
    expect(
      createHash("sha256")
        .update(Buffer.from(definition.replace("ALTER PROCEDURE", "CREATE PROCEDURE"), "utf16le"))
        .digest("hex")
        .toUpperCase(),
    ).toBe(expected);
  }
  expect(
    sql.match(
      /GRANT EXECUTE ON OBJECT::guarded\.(ArchiveVariant|RestoreVariant) TO ProductFlow_GuardedExecutor;/g,
    ),
  ).toHaveLength(2);
  expect(sql).toContain("IF XACT_STATE()<>0 ROLLBACK TRANSACTION");
});
it("enforces Variant archive and restoration safeguards while preserving identity, conversions, prices and historical references", () => {
  for (const d of [archive, restore]) {
    expect(d).toContain("EXEC guarded.LockBoundary 1");
    expect(d).toContain("guarded.StaffAction(@actor,N'catalog.management.read'");
    expect(d).toContain(
      "@state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2",
    );
    expect(d).toContain("INSERT dbo.authorization_audit");
    expect(d).toContain("EXEC guarded.WriteReceipt");
    expect(d).not.toMatch(
      /DELETE FROM dbo\.|UPDATE dbo\.products|UPDATE dbo\.variant_units|UPDATE dbo\.product_prices|UPDATE dbo\.inventory_batches|UPDATE dbo\.seller_allocations/,
    );
  }
  expect(archive).toContain("guarded.ClaimReceipt 51");
  expect(archive).toContain("kind=N'BASELINE_COMPLETE'");
  expect(archive).toContain("c.batch_id IS NULL OR c.remaining<>0");
  expect(archive).toContain("a.remaining<>0");
  expect(archive).toContain("NOT IN(N'COMPLETED',N'CANCELLED')");
  expect(archive).toContain("UPDATE dbo.product_variants SET active=0 WHERE id=@variant");
  expect(restore).toContain("guarded.ClaimReceipt 52");
  expect(restore).toContain(
    "@parent_active<>1 OR @parent_deleted_at IS NOT NULL OR @parent_deleted_by IS NOT NULL",
  );
  expect(restore).toContain("unit_id=@base AND base_factor=1");
  expect(restore).toContain("c.base_factor % POWER");
  expect(restore).toContain("INDEX(PK_unit_compatibilities)");
  expect(restore).toContain("dbo.product_prices");
  expect(restore.indexOf("INDEX(PK_units)")).toBeLessThan(restore.indexOf("INDEX(PK_products)"));
  expect(restore.indexOf("INDEX(PK_products)")).toBeLessThan(
    restore.indexOf("INDEX(PK_product_variants)"),
  );
  expect(restore).toContain("UPDATE dbo.product_variants SET active=1 WHERE id=@variant");
});
it("models FIFO-before-archive and archive-before-order with preserved original batch costs and nonterminal references", () => {
  const catalog = {
    batches: [
      {
        id: 1,
        variantId: 12,
        receivedAt: "2026-01-01T00:00:00Z",
        expiresAt: null,
        costPerBaseUnit: "7",
      },
      {
        id: 2,
        variantId: 12,
        receivedAt: "2026-02-01T00:00:00Z",
        expiresAt: null,
        costPerBaseUnit: "11",
      },
    ],
    variants: [],
  } as unknown as OrderCatalog;
  const snapshot: Pick<OrderState, "allocations" | "movements"> = {
    allocations: [
      { id: 1, sellerId: 7, batchId: 1, remainingMilli: "1000" },
      { id: 2, sellerId: 7, batchId: 2, remainingMilli: "1000" },
    ],
    movements: [],
  };
  const line = { variantId: 12, sku: "SKU", baseQuantityMilli: "2000" };
  // An in-flight order blocks archive. After completion, only known-zero physical balances permit archive.
  const allowed = (active: boolean, centralKnown: boolean, hasNonterminal: boolean) =>
    active &&
    centralKnown &&
    !hasNonterminal &&
    snapshot.allocations.every((a) => a.remainingMilli === "0");
  expect(allowed(true, true, true)).toBe(false);
  deductFifo(catalog, snapshot, 7, "synthetic-order", [line], "2026-12-23T12:00:00Z");
  expect(snapshot.movements.map((m) => [m.batchId, m.cost])).toEqual([
    [1, "7"],
    [2, "11"],
  ]);
  expect(allowed(true, true, true)).toBe(false);
  expect(allowed(true, false, false)).toBe(false);
  expect(allowed(true, true, false)).toBe(true);
  const historical = structuredClone(snapshot.movements);
  expect(allowed(false, true, false)).toBe(false);
  expect(() => deductFifo(catalog, snapshot, 7, "later", [line], "2026-12-23T12:00:00Z")).toThrow();
  expect(snapshot.movements).toEqual(historical);
});
it("allows only independently granted Variant transition controls and rejects identity or conversion changes", () => {
  const state = "A".repeat(64);
  expect(
    productVariantWriteSchemas.archiveVariant.safeParse({ id: 9, expectedState: state, sku: "new" })
      .success,
  ).toBe(false);
  expect(
    productVariantWriteSchemas.restoreVariant.safeParse({
      id: 9,
      expectedState: state,
      baseUnitId: 2,
    }).success,
  ).toBe(false);
  const row: CatalogManagementDetails["variants"] = {
    id: 9,
    name: "Synthetic Variant",
    productId: 2,
    productLabel: "Synthetic Product",
    active: true,
    sku: "A",
    barcode: null,
    baseUnitId: 1,
    baseUnitLabel: "g",
    titleFa: null,
    titleEn: null,
    sellingUnits: [{ unitId: 1, baseFactor: 1, label: "g" }],
    expectedState: state,
  };
  const render = (snapshot: typeof row) =>
    renderToStaticMarkup(
      createElement(CatalogLifecycleControls, {
        row: snapshot,
        refreshing: false,
        onRefresh: () => undefined,
      }),
    );
  granted.splice(0, granted.length, "archiveVariant");
  expect(render(row)).toContain("Archive");
  expect(render({ ...row, active: false })).toBe("");
  granted.splice(0, granted.length, "restoreVariant");
  expect(render({ ...row, active: false })).toContain("Restore");
  expect(render(row)).toBe("");
  granted.splice(0);
});
