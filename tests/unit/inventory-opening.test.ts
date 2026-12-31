import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextRequest } from "next/server";
import type { Prisma, PrismaClient } from "@prisma/client";
import { afterEach, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import type { AuthorizationContext } from "@/application/services/authorization-service";
import { requireInventoryOpening } from "@/application/services/inventory-opening";
import { inventoryOpeningSchema } from "@/application/validation/inventory-opening";
import { inventoryReadQuery } from "@/application/validation/inventory-read";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { guardedReceiptProcedureIdSchema } from "@/infrastructure/persistence/guarded-receipt-repository";
import { SqlServerInventoryReader } from "@/infrastructure/persistence/repositories/sql-server/inventory-reader";
import { POST } from "@/app/api/v1/staff/inventory/opening/route";
import { InventoryOpeningEditor } from "@/features/catalog/inventory-opening-editor";
import { inventoryReadConfigured } from "@/server/composition/inventory";
import { currentAuthorization } from "@/server/authorization/current";
import { getGuardedAdministration } from "@/server/composition/application-authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
vi.mock("@/server/composition/inventory", () => ({ inventoryReadConfigured: vi.fn() }));
vi.mock("@/server/authorization/current", () => ({ currentAuthorization: vi.fn() }));
vi.mock("@/server/authorization/identity", () => ({ getCurrentIdentity: vi.fn() }));
vi.mock("@/server/composition/application-authentication", () => ({
  getGuardedAdministration: vi.fn(),
}));
vi.mock("@/server/authentication/http", async (original) => ({
  ...(await original<typeof import("@/server/authentication/http")>()),
  validAuthenticationOrigin: (r: NextRequest) =>
    r.headers.get("origin") === "http://localhost:3000",
}));
const binding = { accountId: 7, sessionReference: "synthetic-session" };
const existing = {
  kind: "existing" as const,
  batchId: 4,
  quantity: "0",
  countedOn: "2026-12-20",
  evidence: "actual count reference",
};
const lot = {
  kind: "new" as const,
  variantId: 12,
  batchNumber: "Case-Lot",
  supplierId: null,
  purchaseDate: null,
  receivedOn: "2026-12-19",
  expiresOn: null,
  cost: "9223372036854775807",
  quantity: "1.250",
  countedOn: "2026-12-20",
  evidence: "verified count reference",
};
const complete = {
  kind: "complete" as const,
  complete: true as const,
  countedOn: "2026-12-20",
  evidence: "complete verified count",
};
function actor(actions: AuthorizationAction[]): AuthorizationContext {
  return {
    user: {
      id: 7,
      name: "Synthetic",
      mobile: "",
      accountType: AccountType.STAFF,
      isActive: true,
      isSuperAdmin: false,
      roles: [],
    },
    actions: new Set(actions),
    grants: new Set(),
  };
}
const allowed: AuthorizationAction[] = [
  "staff.enter",
  "inventory.stock.read",
  "inventory.stock.read.all",
  "inventory.batches.create",
];
afterEach(() => vi.resetAllMocks());
it("accepts only explicit verified existing observations new lots and complete attestation", () => {
  expect(inventoryOpeningSchema.parse(existing)).toMatchObject({ quantity: "0" });
  expect(inventoryOpeningSchema.parse(lot)).toMatchObject({
    quantity: "1.250",
    cost: "9223372036854775807",
    supplierId: null,
  });
  expect(inventoryOpeningSchema.parse(complete)).toMatchObject({ complete: true });
  for (const body of [
    { ...existing, quantity: "" },
    { ...existing, quantity: "0.0001" },
    { ...existing, quantity: "-2" },
    { ...existing, evidence: "  " },
    { ...existing, sellerId: 8 },
    { ...lot, quantity: "0" },
    { ...lot, batchNumber: " wrong " },
    { ...lot, cost: "9223372036854775808" },
    { ...lot, expiresOn: "2026-12-18" },
    { ...complete, complete: false },
    { kind: "transfer" },
  ])
    expect(inventoryOpeningSchema.safeParse(body).success).toBe(false);
});
it("requires independent opening and all location authority", () => {
  expect(() => requireInventoryOpening(actor(allowed))).not.toThrow();
  expect(() =>
    requireInventoryOpening(actor(allowed.filter((x) => x !== "inventory.stock.read.all"))),
  ).toThrow();
  expect(() =>
    requireInventoryOpening(actor(allowed.filter((x) => x !== "inventory.batches.create"))),
  ).toThrow();
});
it("uses exact guarded procedure 47 and reconciles the original receipt on uncertain commit", async () => {
  const query = vi
    .fn()
    .mockResolvedValueOnce([{ utc: "2026-12-20T12:00:00.1234567" }])
    .mockResolvedValueOnce([{ contract_version: 1, outcome: 1, reason: "OK", resource_id: 9 }])
    .mockResolvedValueOnce([
      {
        contract_version: 1,
        outcome: 1,
        reason: "OK",
        resource_id: 9,
        resource_version: null,
        reconciled: true,
      },
    ]);
  let calls = 0;
  const writer = {
    $transaction: vi.fn(async (work, options) => {
      expect(options.isolationLevel).toBe("Serializable");
      const r = await work({ $queryRaw: query });
      if (++calls === 1) throw Error("synthetic lost acknowledgment");
      return r;
    }),
  };
  const admin = new GuardedAdministration(
    {} as PrismaClient,
    writer,
    new Uint8Array(32).fill(1),
    1,
  );
  await expect(admin.executeInventoryOpening(binding, existing)).resolves.toEqual({ id: 9 });
  expect(query.mock.calls[1]).toContainEqual(
    expect.objectContaining({ sql: "guarded.RegisterInventoryOpening" }),
  );
  expect(query.mock.calls[1]).toContainEqual(
    expect.objectContaining({ values: [JSON.stringify(inventoryOpeningSchema.parse(existing))] }),
  );
  expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
  expect(query.mock.calls[2]).toContain(47);
  expect(writer.$transaction).toHaveBeenCalledTimes(2);
});
it("rolls back a rejected opening before recording the bounded receipt", async () => {
  const states: string[] = [];
  const query = vi
    .fn()
    .mockResolvedValueOnce([{ utc: "2026-12-20T12:00:00.1234567" }])
    .mockResolvedValueOnce([{ contract_version: 1, outcome: 3, reason: "CONFLICT" }])
    .mockResolvedValueOnce([{ contract_version: 1, outcome: 1, reason: "OK", audit_id: 99 }]);
  const writer = {
    $transaction: vi.fn(async (work) => {
      states.push("begin");
      try {
        const r = await work({ $queryRaw: query });
        states.push("commit");
        return r;
      } catch (e) {
        states.push("rollback");
        throw e;
      }
    }),
  };
  const admin = new GuardedAdministration(
    {} as PrismaClient,
    writer,
    new Uint8Array(32).fill(1),
    1,
  );
  await expect(admin.executeInventoryOpening(binding, existing)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  expect(states).toEqual(["begin", "rollback", "begin", "commit"]);
  expect(query.mock.calls[2]).toContain(47);
  expect(query.mock.calls[2]).toContain("inventory.batches.create");
  expect(guardedReceiptProcedureIdSchema.safeParse(47).success).toBe(true);
  expect(guardedReceiptProcedureIdSchema.safeParse(55).success).toBe(false);
});
function request(body: unknown, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/v1/staff/inventory/opening", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
it("rejects unsafe runtime and unauthorized or malformed opening before guarded composition", async () => {
  vi.mocked(inventoryReadConfigured).mockReturnValue(false);
  expect((await POST(request(existing))).status).toBe(503);
  expect(currentAuthorization).not.toHaveBeenCalled();
  vi.mocked(inventoryReadConfigured).mockReturnValue(true);
  vi.mocked(currentAuthorization).mockResolvedValue(actor(["staff.enter", "inventory.stock.read"]));
  expect((await POST(request(existing))).status).toBe(403);
  vi.mocked(currentAuthorization).mockResolvedValue(actor(allowed));
  expect((await POST(request({ ...existing, quantity: "-1" }))).status).toBe(400);
  expect((await POST(request(existing, "https://example.invalid"))).status).toBe(403);
  expect(getGuardedAdministration).not.toHaveBeenCalled();
});
it("projects known central observations separately without fabricating a full count", async () => {
  const statements: Prisma.Sql[] = [];
  const client = {
    $queryRaw<T>(statement: Prisma.Sql | TemplateStringsArray): Promise<T> {
      if (!("sql" in statement)) throw Error("Expected SQL");
      statements.push(statement);
      return Promise.resolve((statement.sql.includes("COUNT(*)") ? [{ total: 0 }] : []) as T);
    },
  };
  const query = inventoryReadQuery.parse({});
  const incomplete = new SqlServerInventoryReader(client, undefined, true, false);
  expect(
    (await incomplete.list("stock", query, { sellerId: null, costs: false })).centralStatus,
  ).toBe("unreconciled");
  expect(statements[0].sql).toContain("CAST(NULL AS decimal(19,6)) AS centralPhysical");
  await incomplete.list("batches", query, { sellerId: null, costs: false });
  expect(statements[2].sql).toContain("LEFT JOIN dbo.central_batch_balances");
  expect(statements[2].sql).toContain("b.batch_number");
  expect(statements[2].sql).not.toContain("cost_per_base_unit");
  const completeReader = new SqlServerInventoryReader(client, undefined, true, true);
  expect(
    (await completeReader.list("stock", query, { sellerId: null, costs: false })).centralStatus,
  ).toBe("reconciled");
  expect(statements[4].sql).toContain("AS shopPhysical");
  await completeReader.list("stock", query, { sellerId: 7, costs: false });
  expect(statements[6].sql).not.toContain("AS shopPhysical");
  await expect(
    completeReader.listJournal(query, { sellerId: 7, costs: false }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await completeReader.listJournal(query, { sellerId: null, costs: false });
  expect(statements[8].sql).toContain("dbo.inventory_stock_postings");
  expect(statements[8].sql).not.toContain("j.unit_cost");
});
it("renders evidence-driven opening controls and no inferred quantity or transfer control", () => {
  const client = new QueryClient();
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(InventoryOpeningEditor, { locale: "en", lookup: true }),
    ),
  );
  expect(html).toContain("Owner count evidence reference");
  expect(html).toContain("Confirm complete central count");
  expect(html).not.toContain("Transfer stock");
  expect(html).not.toContain('name="quantity" value="0"');
});
it("pins the manifest and narrow migration contract without actual opening or transfer writes at deployment", () => {
  const root = "docs/migrations/drafts/INV-BATCH-001";
  const bytes = readFileSync(root + ".manifest.json"),
    m = JSON.parse(bytes.toString("utf8"));
  const sqlText = readFileSync(root + ".sql", "utf8"),
    verify = readFileSync(root + ".owner-verify.sql", "utf8");
  const hash = createHash("sha256").update(bytes).digest("hex");
  expect(sqlText).toContain(hash);
  expect(verify).toContain(hash);
  expect(m.receiptProcedureIds.at(-1)).toBe(47);
  expect(m.registry.actions.map((a: { code: string }) => a.code)).toEqual([
    "inventory.batches.create",
    "inventory.suppliers.lookup",
  ]);
  expect(sqlText).not.toContain("inventory.transfers.create");
  expect(sqlText).not.toContain("inventory.allocations.clear");
  expect(sqlText).not.toMatch(/INSERT (?:INTO )?dbo\.seller_allocations/i);
  expect(sqlText).toContain("BASELINE_COMPLETE");
  expect(sqlText).toContain("CK_inventory_post_location");
  expect(sqlText).toContain("SELECT COUNT(*) FROM dbo.central_batch_balances)<>0");
  for (const [name, expected] of Object.entries(m.postModuleHashes)) {
    const defs = [...sqlText.matchAll(/EXEC sys\.sp_executesql N'((?:''|[^'])*)';/gs)].map((x) =>
      x[1].replaceAll("''", "'"),
    );
    const def = defs.find((x) => x.includes("PROCEDURE guarded." + name));
    expect(def).toBeDefined();
    expect(
      createHash("sha256")
        .update(Buffer.from(def!.replace("ALTER PROCEDURE", "CREATE PROCEDURE"), "utf16le"))
        .digest("hex")
        .toUpperCase(),
    ).toBe(expected);
  }
});
