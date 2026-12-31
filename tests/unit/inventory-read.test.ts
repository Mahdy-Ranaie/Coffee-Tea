import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import type { AuthorizationContext } from "@/application/services/authorization-service";
import { requireInventoryRead } from "@/application/services/inventory-read";
import { inventoryReadQuery } from "@/application/validation/inventory-read";
import { parseGridQuery } from "@/application/validation/grid-query";
import { SqlServerInventoryReader } from "@/infrastructure/persistence/repositories/sql-server/inventory-reader";
import { inventoryReadViews, type InventoryReadRow } from "@/application/dto/inventory-read";
import { InventoryReadScreen, fetchInventoryPage } from "@/features/catalog/inventory-read-screen";
import { GET } from "@/app/api/v1/staff/inventory/[view]/route";
import { currentAuthorization } from "@/server/authorization/current";
import { createInventoryReader, inventoryReadConfigured } from "@/server/composition/inventory";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
vi.mock("@/server/authorization/current", () => ({ currentAuthorization: vi.fn() }));
vi.mock("@/server/authorization/identity", () => ({ getCurrentIdentity: vi.fn() }));
vi.mock("@/server/composition/inventory", () => ({
  createInventoryReader: vi.fn(),
  inventoryReadConfigured: vi.fn(),
}));
const { primary, config, runtimePool } = vi.hoisted(() => ({
  primary: vi.fn(),
  config: vi.fn(),
  runtimePool: vi.fn(),
}));
vi.mock("@/server/config/isolated-sql-server", () => ({
  primaryDevelopmentSqlSelected: primary,
  readIsolatedSqlConfig: config,
  applicationSqlLogins: {
    runtime: { login: "ProductFlow_App" },
    guardedWriter: { login: "ProductFlow_GuardedWriter" },
  },
}));
vi.mock("@/server/composition/isolated-sql-server", () => ({ getIsolatedRuntimeSql: runtimePool }));
vi.mock("@/server/composition/preferences", () => ({ getLocalizedTitleLocale: vi.fn() }));
const { grid } = vi.hoisted(() => ({ grid: vi.fn() }));
vi.mock("@/components/data-grid/server-data-grid", () => ({
  ServerDataGrid: (props: object) => {
    grid(props);
    return createElement("div", null, "Grid");
  },
}));

function actor(
  actions: AuthorizationAction[],
  isActive = true,
  accountType = AccountType.STAFF,
): AuthorizationContext {
  return {
    user: {
      id: 33,
      name: "Synthetic staff",
      mobile: "",
      accountType,
      isActive,
      isSuperAdmin: false,
      roles: [],
    },
    actions: new Set(actions),
    grants: new Set(),
  };
}
const basic = ["staff.enter", "inventory.stock.read"] as const;
function capture(rows: InventoryReadRow[] = []) {
  const statements: Prisma.Sql[] = [];
  const client = {
    $queryRaw<T>(statement: Prisma.Sql | TemplateStringsArray): Promise<T> {
      if (!("sql" in statement)) throw new Error("Expected SQL parameters");
      statements.push(statement);
      return Promise.resolve(
        (statement.sql.includes("COUNT(*)") ? [{ total: rows.length }] : rows) as T,
      );
    },
  };
  return { reader: new SqlServerInventoryReader(client), statements };
}
const query = inventoryReadQuery.parse({
  page: "2",
  pageSize: "25",
  search: "a%_",
  sortBy: "sku",
  variantId: "77",
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("independent inventory authority", () => {
  it("denies unrelated, inactive, and customer access", () => {
    expect(() => requireInventoryRead(actor(["staff.enter"]), "stock")).toThrow();
    expect(() => requireInventoryRead(actor([...basic], false), "stock")).toThrow();
    expect(() =>
      requireInventoryRead(actor([...basic], true, AccountType.CUSTOMER), "stock"),
    ).toThrow();
  });
  it("keeps cost, movement and all-location grants independent", () => {
    expect(requireInventoryRead(actor([...basic]), "allocations")).toEqual({
      sellerId: 33,
      costs: false,
    });
    expect(() => requireInventoryRead(actor([...basic]), "movements")).toThrow();
    expect(requireInventoryRead(actor([...basic, "inventory.cost.read"]), "batches")).toEqual({
      sellerId: 33,
      costs: true,
    });
    expect(
      requireInventoryRead(
        actor(["staff.enter", "inventory.movements.read", "inventory.stock.read.all"]),
        "movements",
      ),
    ).toEqual({ sellerId: null, costs: false });
    expect(() =>
      requireInventoryRead(actor(["staff.enter", "inventory.movements.read"]), "batches"),
    ).toThrow();
  });
  it("rejects scope override, cost sort, repeated query, and excessive pages", () => {
    for (const raw of [
      "sellerId=9",
      "costs=true",
      "sortBy=cost",
      "pageSize=1000",
      "page=1000001",
      "variantId=2147483648",
      "search=a&search=b",
    ])
      expect(parseGridQuery(inventoryReadQuery, new URLSearchParams(raw)).ok).toBe(false);
  });
});

describe("bounded projected reads", () => {
  it.each(inventoryReadViews)("scopes %s rows and counts, and keeps cost absent", async (view) => {
    const { reader, statements } = capture();
    await reader.list(view, query, { sellerId: 33, costs: false });
    expect(statements).toHaveLength(2);
    for (const statement of statements) {
      expect(statement.values).toContain(33);
      expect(statement.values).toContain(77);
      expect(statement.sql).toMatch(/seller_id=\?/);
      expect(statement.sql).not.toMatch(/cost_per_base_unit|m\.unit_cost|m\.cost|\.mobile|\.email/);
    }
    expect(statements[0].sql).toContain("OFFSET ? ROWS FETCH NEXT ? ROWS ONLY");
    expect(statements[0].values.slice(-2)).toEqual([25, 25]);
    expect(statements[0].sql).toMatch(/ORDER BY v\.sku ASC, .*\.id ASC/);
    expect(statements[0].values).toContain("%a~%~_%");
  });
  it("projects exact physical and eligible balances and unknown central separately", async () => {
    const row = {
      id: 1,
      variantId: 1,
      sku: "S",
      variant: "Synthetic",
      baseUnit: "g",
      physical: "9999999999999.123456",
      eligible: "0.000000",
      centralPhysical: null,
      shopAvailable: null,
    } as const;
    const { reader, statements } = capture([row]);
    const result = await reader.list("stock", query, { sellerId: null, costs: false });
    expect(result).toMatchObject({ scope: "all", centralStatus: "unreconciled", items: [row] });
    expect(statements[0].sql).toContain("SUM(a.remaining)");
    expect(statements[0].sql).toContain("b.received_at<=?");
    expect(statements[0].sql).toContain("b.expires_at>?");
    expect(statements[0].sql).toContain("a.remaining>0");
    expect(statements[0].sql).toContain("CAST(NULL AS decimal(19,6)) AS centralPhysical");
    expect(statements[0].sql).not.toContain("float");
    const times = statements[0].values.filter((value) => value instanceof Date);
    expect(times.length).toBeGreaterThan(0);
    expect(new Set(times.map(String)).size).toBe(1);
  });
  it("retrieves only stored costs for authorized batch and sale reads", async () => {
    const { reader, statements } = capture();
    await reader.list("batches", query, { sellerId: null, costs: true });
    expect(statements[0].sql).toContain("b.cost_per_base_unit");
    expect(statements[0].sql).toContain("CAST(NULL AS int) AS supplierId");
    expect(statements[0].sql).toContain("CAST(NULL AS date) AS purchaseDate");
    expect(statements[0].sql).toContain("CAST(NULL AS nvarchar(60)) AS batchNumber");
    await reader.list("movements", query, { sellerId: null, costs: true });
    expect(statements[2].sql).toContain("m.unit_cost");
    expect(statements[2].sql).toContain("m.cost");
    expect(statements[2].sql).not.toContain("b.cost_per_base_unit");
  });
});

const request = (search = "", view = "allocations") =>
  GET(new NextRequest("http://localhost/api/v1/staff/inventory/" + view + search), {
    params: Promise.resolve({ view }),
  });
it("returns unavailable before authorization or SQL when the restricted configuration is unresolved", async () => {
  vi.mocked(inventoryReadConfigured).mockReturnValue(false);
  expect((await request()).status).toBe(503);
  expect(currentAuthorization).not.toHaveBeenCalled();
  expect(createInventoryReader).not.toHaveBeenCalled();
});
it("rejects unauthorized and untrusted scope without repository access", async () => {
  vi.mocked(inventoryReadConfigured).mockReturnValue(true);
  vi.mocked(currentAuthorization).mockResolvedValue(actor(["staff.enter"]));
  expect((await request()).status).toBe(403);
  vi.mocked(currentAuthorization).mockResolvedValue(actor([...basic]));
  expect((await request("?sellerId=8")).status).toBe(400);
  expect(createInventoryReader).not.toHaveBeenCalled();
});
it("derives scope from current identity and disables shared caching", async () => {
  vi.mocked(inventoryReadConfigured).mockReturnValue(true);
  vi.mocked(currentAuthorization).mockResolvedValue(actor([...basic]));
  const { reader } = capture();
  const list = vi.spyOn(reader, "list");
  vi.mocked(createInventoryReader).mockResolvedValue(reader);
  const response = await request("?pageSize=10");
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(list).toHaveBeenCalledWith("allocations", expect.anything(), {
    sellerId: 33,
    costs: false,
  });
});
it("shows read-only unreconciled and unavailable states without cost or movement controls", () => {
  const props: ComponentProps<typeof InventoryReadScreen> = {
    view: "stock",
    locale: "en",
    actorId: 33,
    all: false,
    costs: false,
    views: ["stock", "batches", "allocations"],
    available: false,
  };
  const html = renderToStaticMarkup(createElement(InventoryReadScreen, props));
  expect(html).toContain("unreconciled");
  expect(html).toContain("Inventory reads are currently unavailable");
  expect(html).not.toContain("/movements");
  expect(grid).not.toHaveBeenCalled();
  renderToStaticMarkup(createElement(InventoryReadScreen, { ...props, available: true }));
  expect(grid).toHaveBeenCalledWith(
    expect.objectContaining({ queryKey: ["inventory-read", 33, false, false, "stock"] }),
  );
  const columns = grid.mock.calls[0][0].columns;
  expect(
    columns
      .find((column: { key: string }) => column.key === "centralPhysical")
      .cell({ centralPhysical: null }),
  ).toBe("Unknown");
  expect(
    columns
      .find((column: { key: string }) => column.key === "physical")
      .cell({ physical: "0.000000" }),
  ).toBe("0.000000");
  expect(columns.some((column: { key: string }) => column.key === "unitCost")).toBe(false);
});
it("rejects unavailable responses rather than displaying an empty synthetic page", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  await expect(
    fetchInventoryPage(
      "stock",
      { page: 1, pageSize: 10, search: "", sortBy: "id", sortOrder: "asc", filters: {} },
      new AbortController().signal,
    ),
  ).rejects.toThrow();
});

it("retains existing URLs outside the catalog-management layout so seller-only grants can reach the read screens", () => {
  for (const suffix of [
    "page.tsx",
    "batches/page.tsx",
    "allocations/page.tsx",
    "movements/page.tsx",
  ]) {
    expect(existsSync("src/app/(staff)/staff/(inventory)/catalog/inventory/" + suffix)).toBe(true);
    expect(existsSync("src/app/(staff)/staff/catalog/inventory/" + suffix)).toBe(false);
  }
});
it("binds the deployment and verifier to the exact manifest and restricts registry/grant changes", () => {
  const prefix = "docs/migrations/drafts/INV-READ-001";
  const manifestBytes = readFileSync(prefix + ".manifest.json");
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const hash = createHash("sha256").update(manifestBytes).digest("hex");
  const sql = readFileSync(prefix + ".sql", "utf8");
  const verifier = readFileSync(prefix + ".owner-verify.sql", "utf8");
  expect(sql).toContain(hash);
  expect(verifier).toContain(hash);
  expect(manifest.registry.actions).toEqual([
    "inventory.stock.read",
    "inventory.stock.read.all",
    "inventory.cost.read",
    "inventory.movements.read",
  ]);
  expect(
    manifest.registry.assignments.filter((entry: { roleId: number }) => entry.roleId === 202),
  ).toEqual([{ roleId: 202, code: "inventory.stock.read" }]);
  expect(
    sql.match(/GRANT SELECT ON OBJECT::dbo\.inventory_movements TO ProductFlow_Runtime;/g),
  ).toHaveLength(1);
  expect(sql).not.toMatch(
    /(?:INSERT|UPDATE|DELETE)\s+(?:INTO\s+)?dbo\.(?:inventory_batches|seller_allocations|inventory_movements|variant_units|product_prices|order_items|invoices)\b/i,
  );
  expect(sql).toContain("EXEC guarded.LockBoundary 1");
  expect(sql).toContain("ROLLBACK TRANSACTION");
});

it("fails closed on owner or shared application credentials until distinct restricted identities resolve", async () => {
  const actual = await vi.importActual<typeof import("@/server/composition/inventory")>(
    "@/server/composition/inventory",
  );
  primary.mockReturnValue(true);
  config.mockReturnValue({ user: "sa" });
  expect(actual.inventoryReadConfigured()).toBe(false);
  await expect(actual.createInventoryReader()).rejects.toMatchObject({ code: "UNAVAILABLE" });
  expect(runtimePool).not.toHaveBeenCalled();
  config.mockReturnValue({ user: "ProductFlow_App" });
  expect(actual.inventoryReadConfigured()).toBe(false);
  config.mockImplementation((identity: string) => ({
    user: identity === "runtime" ? "ProductFlow_App" : "ProductFlow_GuardedWriter",
  }));
  expect(actual.inventoryReadConfigured()).toBe(true);
  expect(runtimePool).not.toHaveBeenCalled();
});
