import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextRequest } from "next/server";
import type { PrismaClient, Prisma } from "@prisma/client";
import { afterEach, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import type { AuthorizationContext } from "@/application/services/authorization-service";
import type { OrderCatalog, OrderState } from "@/application/interfaces/order-repository";
import { projectInventoryAdjustment } from "@/domain/services/inventory-adjustment";
import { deductFifo } from "@/application/services/order-stock";
import { requireInventoryAdjustment } from "@/application/services/inventory-adjustment";
import { inventoryAdjustmentSchema } from "@/application/validation/inventory-adjustment";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { guardedReceiptProcedureIdSchema } from "@/infrastructure/persistence/guarded-receipt-repository";
import { SqlServerInventoryReader } from "@/infrastructure/persistence/repositories/sql-server/inventory-reader";
import { inventoryReadQuery } from "@/application/validation/inventory-read";
import { POST } from "@/app/api/v1/staff/inventory/adjustments/route";
import {
  InventoryAdjustmentEditor,
  inventoryAdjustmentTarget,
} from "@/features/catalog/inventory-adjustment-editor";
import { submitInventoryAdjustment } from "@/features/catalog/inventory-adjustment-api";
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
const input = {
  location: "seller" as const,
  batchId: 4,
  allocationId: 9,
  kind: "decrease" as const,
  quantity: "1.250",
  reason: "Count correction reference",
  expectedBalance: "10.000000",
  expectedVersion: "3",
  verifiedCorrection: false,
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
  "inventory.adjustments.create",
];
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
it("validates all four adjustment types and exact nonnegative projected balances", () => {
  for (const kind of ["increase", "decrease", "damage", "expiry"] as const) {
    const data = inventoryAdjustmentSchema.parse({
      ...input,
      kind,
      verifiedCorrection: kind === "increase",
    });
    expect(projectInventoryAdjustment(data.expectedBalance, data.quantity, kind, 3)).toBe(
      kind === "increase" ? "11.250000" : "8.750000",
    );
  }
  expect(projectInventoryAdjustment("1.000000", "1", "decrease", 0)).toBe("0.000000");
  expect(projectInventoryAdjustment("1", "0.001", "decrease", 2)).toBeNull();
  expect(projectInventoryAdjustment("1", "2", "damage", 3)).toBeNull();
  expect(projectInventoryAdjustment("9999999999999.999000", "0.001", "increase", 3)).toBeNull();
  for (const body of [
    { ...input, quantity: "0" },
    { ...input, quantity: "-1" },
    { ...input, quantity: "0.0001" },
    { ...input, quantity: "11" },
    { ...input, reason: "  " },
    { ...input, reason: "x".repeat(241) },
    { ...input, expectedVersion: "abc" },
    { ...input, expectedVersion: "9223372036854775808" },
    { ...input, kind: "increase" },
    { ...input, verifiedCorrection: true },
    { ...input, location: "central" },
    { ...input, kind: "transfer" },
    { ...input, cost: "1" },
  ])
    expect(inventoryAdjustmentSchema.safeParse(body).success).toBe(false);
  const { allocationId, ...central } = input;
  expect(allocationId).toBe(9);
  expect(inventoryAdjustmentSchema.safeParse({ ...central, location: "central" }).success).toBe(
    true,
  );
});
it("requires independent adjustment and all-location authority", () => {
  expect(() => requireInventoryAdjustment(actor(allowed))).not.toThrow();
  for (const action of allowed)
    expect(() => requireInventoryAdjustment(actor(allowed.filter((x) => x !== action)))).toThrow();
});
function request(body: unknown, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/v1/staff/inventory/adjustments", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
it("rejects unsafe runtime, wrong origin, scope and malformed corrections before guarded composition", async () => {
  vi.mocked(inventoryReadConfigured).mockReturnValue(false);
  expect((await POST(request(input))).status).toBe(503);
  expect(currentAuthorization).not.toHaveBeenCalled();
  vi.mocked(inventoryReadConfigured).mockReturnValue(true);
  vi.mocked(currentAuthorization).mockResolvedValue(actor(allowed.slice(0, 3)));
  expect((await POST(request(input))).status).toBe(403);
  vi.mocked(currentAuthorization).mockResolvedValue(actor(allowed));
  expect((await POST(request(input, "https://example.invalid"))).status).toBe(403);
  expect((await POST(request({ ...input, quantity: "0" }))).status).toBe(400);
  expect((await POST(request({ ...input, reason: "x".repeat(5000) }))).status).toBe(400);
  expect(getGuardedAdministration).not.toHaveBeenCalled();
});
it("binds the confirmed payload to procedure 48 and reconciles the original receipt on uncertain commit", async () => {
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
      const result = await work({ $queryRaw: query });
      if (++calls === 1) throw Error("synthetic lost acknowledgment");
      return result;
    }),
  };
  const admin = new GuardedAdministration(
    {} as PrismaClient,
    writer,
    new Uint8Array(32).fill(1),
    1,
  );
  await expect(admin.executeInventoryAdjustment(binding, input)).resolves.toEqual({ id: 9 });
  expect(query.mock.calls[1]).toContainEqual(
    expect.objectContaining({ sql: "guarded.AdjustInventoryStock" }),
  );
  expect(query.mock.calls[1]).toContainEqual(
    expect.objectContaining({ values: [JSON.stringify(inventoryAdjustmentSchema.parse(input))] }),
  );
  expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
  expect(query.mock.calls[2]).toContain(48);
  expect(writer.$transaction).toHaveBeenCalledTimes(2);
});
it("rolls back stale adjustment then records the guarded rejection and preserves receipt bounds", async () => {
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
  await expect(admin.executeInventoryAdjustment(binding, input)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  expect(states).toEqual(["begin", "rollback", "begin", "commit"]);
  expect(query.mock.calls[2]).toContain(48);
  expect(query.mock.calls[2]).toContain("inventory.adjustments.create");
  expect(guardedReceiptProcedureIdSchema.safeParse(48).success).toBe(true);
  expect(guardedReceiptProcedureIdSchema.safeParse(55).success).toBe(false);
});
const at = "2026-12-23T12:00:00Z";
const catalog = {
  batches: [
    {
      id: 4,
      variantId: 12,
      receivedAt: "2026-01-01T00:00:00Z",
      expiresAt: null,
      costPerBaseUnit: "7",
    },
    {
      id: 5,
      variantId: 12,
      receivedAt: "2026-02-01T00:00:00Z",
      expiresAt: null,
      costPerBaseUnit: "11",
    },
  ],
  variants: [],
} as unknown as OrderCatalog;
function orderState(): Pick<OrderState, "allocations" | "movements"> {
  return {
    allocations: [
      { id: 9, sellerId: 7, batchId: 4, remainingMilli: "10000" },
      { id: 10, sellerId: 7, batchId: 5, remainingMilli: "5000" },
    ],
    movements: [],
  };
}
const line = { variantId: 12, sku: "SKU", baseQuantityMilli: "12000" };
it("models FIFO-first and adjustment-first interleavings without losing stock or historical sale cost", () => {
  const fifoFirst = orderState();
  deductFifo(catalog, fifoFirst, 7, "101", [line], at);
  expect(fifoFirst.allocations.map((a) => a.remainingMilli)).toEqual(["0", "3000"]);
  expect(
    fifoFirst.movements.map((m) => [m.batchId, m.quantityMilli, m.costPerBaseUnit, m.cost]),
  ).toEqual([
    [4, "10000", "7", "70"],
    [5, "2000", "11", "22"],
  ]);
  expect(projectInventoryAdjustment("0", input.quantity, input.kind, 3)).toBeNull();
  const adjustFirst = orderState();
  const correction = projectInventoryAdjustment("10", "4", "damage", 3);
  expect(correction).toBe("6.000000");
  adjustFirst.allocations[0].remainingMilli = "6000";
  const prior = structuredClone(adjustFirst);
  expect(() => deductFifo(catalog, adjustFirst, 7, "102", [line], at)).toThrow();
  expect(adjustFirst).toEqual(prior);
  deductFifo(catalog, adjustFirst, 7, "103", [{ ...line, baseQuantityMilli: "7000" }], at);
  expect(adjustFirst.movements.map((m) => [m.batchId, m.cost])).toEqual([
    [4, "42"],
    [5, "11"],
  ]);
  expect(adjustFirst.allocations.map((a) => a.remainingMilli)).toEqual(["0", "4000"]);
});
it("exposes adjustment snapshots only for authorized reads and rejects unreconciled central targets", async () => {
  const statements: Prisma.Sql[] = [];
  const client = {
    $queryRaw<T>(statement: Prisma.Sql | TemplateStringsArray): Promise<T> {
      if (!("sql" in statement)) throw Error("Expected SQL");
      statements.push(statement);
      return Promise.resolve((statement.sql.includes("COUNT(*)") ? [{ total: 0 }] : []) as T);
    },
  };
  const reader = new SqlServerInventoryReader(client, undefined, true, true);
  const query = inventoryReadQuery.parse({});
  await reader.list("allocations", query, { sellerId: 7, costs: false });
  expect(statements[0].sql).not.toContain("balanceVersion");
  await reader.list("allocations", query, { sellerId: null, costs: false, adjustments: true });
  expect(statements[2].sql).toContain("balanceVersion");
  expect(statements[2].sql).toContain("maxDecimals");
  expect(statements[2].sql).not.toContain("cost_per_base_unit");
  const row = {
    id: 9,
    batchId: 4,
    variantId: 12,
    sku: "SKU",
    variant: "Variant",
    baseUnit: "g",
    physical: "10.000000",
    centralPhysical: "10.000000",
    balanceVersion: "3",
    maxDecimals: 3,
    sellerId: 7,
  };
  expect(inventoryAdjustmentTarget(row, "batches", false)).toBeNull();
  expect(inventoryAdjustmentTarget(row, "allocations", false)).toMatchObject({
    allocationId: 9,
    batchId: 4,
    version: "3",
  });
  expect(inventoryAdjustmentTarget({ ...row, balanceVersion: null }, "batches", true)).toBeNull();
  const target = inventoryAdjustmentTarget(row, "allocations", false)!;
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(InventoryAdjustmentEditor, { target, locale: "en", onClose: () => undefined }),
    ),
  );
  expect(html).toContain("Current recorded balance");
  expect(html).toContain("Projected balance");
  expect(html).toContain('name="reason"');
});
it("refreshes only Inventory queries after successful or uncertain adjustment without automatic retries", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ok: true }, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ ok: false }, { status: 409 }));
  vi.stubGlobal("fetch", fetchMock);
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  await expect(submitInventoryAdjustment(input, client)).resolves.toBeUndefined();
  await expect(submitInventoryAdjustment(input, client)).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(invalidate.mock.calls).toEqual([
    [{ queryKey: ["inventory-read"] }],
    [{ queryKey: ["inventory-read"] }],
  ]);
});
it("pins the minimal migration and verifies serialized version guards and atomic single posting contract", () => {
  const root = "docs/migrations/drafts/INV-ADJUST-001";
  const bytes = readFileSync(root + ".manifest.json");
  const manifest = JSON.parse(bytes.toString("utf8"));
  const text = readFileSync(root + ".sql", "utf8");
  const verify = readFileSync(root + ".owner-verify.sql", "utf8");
  const hash = createHash("sha256").update(bytes).digest("hex");
  expect(text).toContain(hash);
  expect(verify).toContain(hash);
  const prior = JSON.parse(
    readFileSync("docs/migrations/drafts/INV-BATCH-001.manifest.json", "utf8"),
  );
  expect(manifest.receiptProcedureIds).toEqual([...prior.receiptProcedureIds, 48]);
  expect(manifest.newBusinessTables).toEqual([]);
  expect(manifest.newBusinessColumns).toEqual([]);
  const definitions = [...text.matchAll(/EXEC sys\.sp_executesql N'((?:''|[^'])*)';/gs)].map((m) =>
    m[1].replaceAll("''", "'"),
  );
  const definition = definitions.find((s) => s.includes("PROCEDURE guarded.AdjustInventoryStock"))!;
  expect(definition).toContain("EXEC guarded.LockBoundary 1");
  expect(definition).toContain("BASELINE_COMPLETE");
  expect(definition).toContain("@version<>@expected_version");
  expect(definition).toContain("@remaining<>@expected_balance");
  expect(definition).toContain("version=@expected_version AND remaining=@expected_balance");
  expect(definition).toContain("EXEC guarded.ClaimReceipt 48");
  expect(definition).toContain("EXEC guarded.WriteReceipt 48");
  expect(definition.match(/INSERT dbo.inventory_stock_postings/g)).toHaveLength(1);
  expect(definition).toContain("INSERT dbo.authorization_audit");
  expect(definition).toContain("INSERT dbo.inventory_stock_operations");
  expect(definition).not.toMatch(/UPDATE dbo\.inventory_batches|INSERT dbo\.seller_allocations/);
  const orderUow = readFileSync(
    "src/infrastructure/persistence/unit-of-work/sql-order-unit-of-work.ts",
    "utf8",
  );
  expect(orderUow).toContain("ProductFlow.Authorization.v1");
  expect(orderUow).toContain("@LockMode = N'Shared'");
  const orderAllocations = readFileSync(
    "src/infrastructure/persistence/repositories/sql-server/order-allocations.ts",
    "utf8",
  );
  expect(orderAllocations).toContain("version: prior.version");
  expect(orderAllocations).toContain("version: { increment: 1n }");
  for (const [name, expected] of Object.entries(manifest.postModuleHashes)) {
    if (name === "RegisterInventoryOpening") {
      expect(expected).toBe(prior.postModuleHashes[name]);
      continue;
    }
    const def = definitions.find((s) => s.includes("PROCEDURE guarded." + name))!;
    expect(
      createHash("sha256")
        .update(Buffer.from(def.replace("ALTER PROCEDURE", "CREATE PROCEDURE"), "utf16le"))
        .digest("hex")
        .toUpperCase(),
    ).toBe(expected);
  }
});
