import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { productVariantWriteSchemas } from "@/application/validation/product-variant-management";
import { catalogPreviewMessages } from "@/features/catalog/catalog-preview-messages";
import { CatalogLifecycleControls } from "@/features/catalog/catalog-management-detail";
import type { ProductVariantWriteOperation } from "@/application/validation/product-variant-management";
import type { CatalogManagementDetails } from "@/application/dto/catalog-management";
import { projectInventoryAdjustment } from "@/domain/services/inventory-adjustment";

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
const root = "docs/migrations/drafts/";
const name = "PRODUCT-LIFECYCLE-001";
const bytes = readFileSync(root + name + ".manifest.json");
const manifest = JSON.parse(bytes.toString("utf8"));
const sql = readFileSync(root + name + ".sql", "utf8");
const verify = readFileSync(root + name + ".owner-verify.sql", "utf8");
const definitions = [...sql.matchAll(/EXEC sys\.sp_executesql N'((?:''|[^'])*)';/gs)].map((m) =>
  m[1].replaceAll("''", "'"),
);
const proc = (name: string) =>
  definitions.find((definition) => definition.includes("PROCEDURE guarded." + name))!;
const archive = proc("ArchiveProduct");
const restore = proc("RestoreProduct");

it("pins the minimal Product archive provenance, exact staged receipts and procedure hashes", () => {
  const prior = JSON.parse(readFileSync(root + "INV-ADJUST-001.manifest.json", "utf8"));
  expect(manifest.receiptConstraint.before).toEqual(prior.receiptProcedureIds);
  expect(manifest.receiptConstraint.after).toEqual([...prior.receiptProcedureIds, 49, 50]);
  expect(manifest.newTables).toEqual([]);
  expect(manifest.newColumns).toEqual(["products.deleted_at", "products.deleted_by"]);
  expect(manifest.restrictedGrants).toEqual({ pre: 125, post: 127 });
  expect(manifest.operations.map((o: { code: string }) => o.code)).toEqual([
    "catalog.products.archive",
    "catalog.products.restore",
  ]);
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
  expect(sql).toContain("FOREIGN KEY(deleted_by) REFERENCES dbo.users(id)");
  expect(sql).toContain(
    "(deleted_at IS NULL AND deleted_by IS NULL) OR (deleted_at IS NOT NULL AND deleted_by IS NOT NULL AND active=0 AND published=0)",
  );
  expect(sql).toContain(
    "DECLARE @starting_count int=@@TRANCOUNT,@starting_state int=XACT_STATE();",
  );
  expect(sql).toContain("IF XACT_STATE()<>0 ROLLBACK TRANSACTION");
  expect(
    sql.match(
      /GRANT EXECUTE ON OBJECT::guarded\.(ArchiveProduct|RestoreProduct) TO ProductFlow_GuardedExecutor;/g,
    ),
  ).toHaveLength(2);
});
it("binds Product archive to confirmed central stock and every child location and nonterminal order reference", () => {
  for (const d of [archive, restore]) {
    expect(d).toContain("EXEC guarded.LockBoundary 1");
    expect(d).toContain("guarded.StaffAction(@actor,N'catalog.management.read'");
    expect(d).toContain(
      "@state COLLATE Latin1_General_100_BIN2<>@expected_state COLLATE Latin1_General_100_BIN2",
    );
    expect(d).toContain("p.deleted_at AS deletedAt,p.deleted_by AS deletedBy");
    expect(d).toContain("INSERT dbo.authorization_audit");
    expect(d).toContain("EXEC guarded.WriteReceipt");
    expect(d).not.toMatch(
      /UPDATE dbo\.product_variants|DELETE FROM dbo\.|UPDATE dbo\.product_prices|UPDATE dbo\.seller_allocations/,
    );
  }
  expect(archive).toContain("guarded.ClaimReceipt 49");
  expect(archive).toContain("kind=N'BASELINE_COMPLETE'");
  expect(archive).toContain("c.batch_id IS NULL OR c.remaining<>0");
  expect(archive).toContain("a.remaining<>0");
  expect(archive).toContain("IX_product_variants_product_id");
  expect(archive).toContain("IX_order_items_product_id");
  expect(archive).toContain("IX_order_items_variant_id");
  expect(archive).toContain("NOT IN(N'COMPLETED',N'CANCELLED')");
  expect(archive).toContain(
    "UPDATE dbo.products SET active=0,published=0,deleted_at=@now,deleted_by=@actor",
  );
  expect(restore).toContain("guarded.ClaimReceipt 50");
  expect(restore).toContain("@deleted_at IS NULL OR @deleted_by IS NULL");
  expect(restore).toContain(
    "UPDATE dbo.products SET active=1,published=0,deleted_at=NULL,deleted_by=NULL",
  );
  const inventory = readFileSync(root + "INV-ADJUST-001.sql", "utf8");
  const opening = readFileSync(root + "INV-BATCH-001.sql", "utf8");
  const order = readFileSync(
    "src/infrastructure/persistence/unit-of-work/sql-order-unit-of-work.ts",
    "utf8",
  );
  expect(inventory).toContain("EXEC guarded.LockBoundary 1");
  expect(inventory).toContain("@variant_active=0 OR @product_active=0");
  expect(opening).toContain("EXEC guarded.LockBoundary 1");
  expect(order).toContain("ProductFlow.Authorization.v1");
  expect(order).toContain("@LockMode = N'Shared'");
});
it("models both serialized archive and increase/opening winner orders at zero, unknown and positive physical stock", () => {
  // Synthetic schedules mirror the SQL gate predicates and use the existing exact adjustment arithmetic.
  type Snapshot = {
    active: boolean;
    complete: boolean;
    central: string | null;
    seller: string;
    openOrders: number;
  };
  const canArchive = (s: Snapshot) =>
    s.active &&
    s.complete &&
    s.central === "0.000000" &&
    s.seller === "0.000000" &&
    s.openOrders === 0;
  const zero: Snapshot = {
    active: true,
    complete: true,
    central: "0.000000",
    seller: "0.000000",
    openOrders: 0,
  };
  expect(canArchive(zero)).toBe(true);
  for (const s of [
    { ...zero, complete: false, central: null },
    { ...zero, central: null },
    { ...zero, central: "1.000000" },
    { ...zero, seller: "1.000000" },
    { ...zero, openOrders: 1 },
  ])
    expect(canArchive(s)).toBe(false);
  const increaseFirst = {
    ...zero,
    seller: projectInventoryAdjustment(zero.seller, "1", "increase", 0)!,
  };
  expect(canArchive(increaseFirst)).toBe(false);
  const archiveFirst = { ...zero, active: false };
  const afterIncrease = archiveFirst.active
    ? projectInventoryAdjustment(archiveFirst.seller, "1", "increase", 0)
    : null;
  expect(afterIncrease).toBeNull();
  const openingPending = { ...zero, complete: false, central: null };
  expect(canArchive(openingPending)).toBe(false);
  const openingFirst = { ...openingPending, complete: true, central: "1.000000" };
  expect(canArchive(openingFirst)).toBe(false);
  expect(zero).toMatchObject({ central: "0.000000", seller: "0.000000" });
});
it("validates the Product lifecycle snapshot and shows only independently authorized archive or provenance-aware restore", () => {
  const state = "a".repeat(64);
  expect(productVariantWriteSchemas.archiveProduct.parse({ id: 9, expectedState: state })).toEqual({
    id: 9,
    expectedState: state.toUpperCase(),
  });
  expect(
    productVariantWriteSchemas.restoreProduct.safeParse({
      id: 9,
      expectedState: state,
      published: true,
    }).success,
  ).toBe(false);
  const row: CatalogManagementDetails["products"] = {
    id: 9,
    name: "Synthetic Product",
    categoryId: 1,
    categoryLabel: "Synthetic",
    active: true,
    published: true,
    titleFa: null,
    titleEn: null,
    description: "",
    expectedState: state,
    lifecycleExpectedState: "B".repeat(64),
    lifecycleArchived: false,
  };
  const render = (snapshot: typeof row) =>
    renderToStaticMarkup(
      createElement(CatalogLifecycleControls, {
        row: snapshot,
        refreshing: false,
        onRefresh: () => undefined,
      }),
    );
  granted.splice(0, granted.length, "archiveProduct");
  expect(render(row)).toContain("Archive");
  expect(render(row)).not.toContain("Restore");
  expect(render({ ...row, active: false, lifecycleArchived: true, published: false })).toBe("");
  granted.splice(0, granted.length, "restoreProduct");
  expect(render({ ...row, active: false, lifecycleArchived: false, published: false })).toContain(
    "no verified archive provenance",
  );
  const html = render({ ...row, active: false, lifecycleArchived: true, published: false });
  expect(html).toContain("Restore");
  expect(html).toContain("Refresh current record");
  granted.splice(0);
});
