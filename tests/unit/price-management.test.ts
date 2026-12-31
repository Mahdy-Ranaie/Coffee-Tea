import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PrismaClient, Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import {
  priceWriteActions,
  priceWriteSchemas,
  priceRequestBytes,
} from "@/application/validation/price-management";
import { catalogManagementLookupQuery } from "@/application/validation/catalog-management";
import { type AuthorizationAction } from "@/application/services/authorization-actions";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { currentAuthorization } from "@/server/authorization/current";
import { getGuardedAdministration } from "@/server/composition/application-authentication";
import { createCatalogManagementReader } from "@/server/composition/catalog-management";
import { priceManagementWrite } from "@/server/catalog/category-http";
import { catalogManagementGet } from "@/server/catalog/management-http";
import { SqlServerCatalogManagementReader } from "@/infrastructure/persistence/repositories/sql-server/catalog-management-reader";
import { priceWritesEnabled } from "@/server/config/product-variant-writes";
import { writePrice } from "@/features/catalog/catalog-management-api";
import { priceUnit } from "@/application/services/order-pricing-service";
import type { OrderCatalog } from "@/application/interfaces/order-repository";

vi.mock("@/server/config/product-variant-writes", () => ({ priceWritesEnabled: vi.fn() }));
vi.mock("@/server/config/isolated-sql-server", () => ({
  primaryDevelopmentSqlSelected: () => true,
}));
vi.mock("@/server/authorization/current", () => ({ currentAuthorization: vi.fn() }));
vi.mock("@/server/authorization/identity", () => ({ getCurrentIdentity: vi.fn() }));
vi.mock("@/server/authentication/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/authentication/http")>()),
  validAuthenticationOrigin: (request: NextRequest) =>
    request.headers.get("origin") === "http://localhost:3000",
}));
vi.mock("@/server/composition/application-authentication", () => ({
  getGuardedAdministration: vi.fn(),
}));
vi.mock("@/server/composition/catalog-management", () => ({
  createCatalogManagementReader: vi.fn(),
}));

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const binding = { accountId: 7, sessionReference: "synthetic-session" };
const state = "a".repeat(64);
const maximum = "9223372036854775807";
const list = { variantId: 2, unitId: 3, priceListId: 4, customerId: null, amount: maximum };
const fixed = { ...list, priceListId: null, customerId: 5 };
const executePrice = vi.fn();
const lookup = vi.fn();
function authorize(actions: AuthorizationAction[]) {
  vi.mocked(currentAuthorization).mockResolvedValue({
    user: {
      id: 7,
      name: "Synthetic Staff",
      mobile: "",
      accountType: AccountType.STAFF,
      isSuperAdmin: false,
      isActive: true,
      roles: [],
    },
    grants: new Set(),
    actions: new Set(["staff.enter", "catalog.management.read", ...actions]),
  });
}
function request(method: string, value: unknown, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/v1/staff/catalog/management/prices", {
    method,
    headers: { origin, host: "localhost:3000", "content-type": "application/json" },
    body: JSON.stringify(value),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(priceWritesEnabled).mockReturnValue(true);
  authorize([
    ...Object.values(priceWriteActions),
    "catalog.prices.list.read",
    "catalog.prices.customer.read",
  ]);
  executePrice.mockResolvedValue({ id: 9 });
  vi.mocked(getGuardedAdministration).mockResolvedValue({
    sessions: { administrativeBinding: vi.fn().mockResolvedValue(binding) },
    guardedAdministration: { executePrice },
  } as unknown as Awaited<ReturnType<typeof getGuardedAdministration>>);
  lookup.mockResolvedValue({ items: [], total: 0 });
  vi.mocked(createCatalogManagementReader).mockResolvedValue({ lookup } as unknown as Awaited<
    ReturnType<typeof createCatalogManagementReader>
  >);
});
afterEach(() => vi.unstubAllGlobals());

describe("Price input and scoped HTTP authority", () => {
  it.each([
    ["0", "0"],
    [" 000 ", "0"],
    ["000" + maximum, maximum],
    [" 9007199254740993 ", "9007199254740993"],
  ])("normalizes exact whole-rial text %s", (amount, expected) => {
    expect(priceWriteSchemas.createPrice.parse({ ...list, amount }).amount).toBe(expected);
    expect(priceWriteSchemas.createPrice.parse({ ...fixed, amount }).amount).toBe(expected);
  });
  it.each(["-1", "1.5", "1e2", "+2", "1 2", "١", "", "9223372036854775808", 10, null])(
    "rejects invalid monetary input %s",
    (amount) => {
      expect(priceWriteSchemas.createPrice.safeParse({ ...list, amount }).success).toBe(false);
    },
  );
  it("rejects both/missing scope, invalid identities and any edit of identity keys", () => {
    for (const change of [
      { customerId: 5 },
      { priceListId: null },
      { unitId: 0 },
      { variantId: 2147483648 },
      { id: 7 },
    ])
      expect(priceWriteSchemas.createPrice.safeParse({ ...list, ...change }).success).toBe(false);
    for (const field of ["variantId", "unitId", "priceListId", "customerId", "expectedRevision"])
      expect(
        priceWriteSchemas.editPrice.safeParse({
          id: 9,
          expectedState: state,
          amount: maximum,
          [field]: 2,
        }).success,
      ).toBe(false);
    expect(
      priceWriteSchemas.removePrice.safeParse({ id: 9, expectedState: state, amount: maximum })
        .success,
    ).toBe(false);
  });
  it("dispatches both scopes and independently authorized amount edit and removal", async () => {
    for (const input of [list, fixed]) {
      expect((await priceManagementWrite(request("POST", input), "prices", [])).status).toBe(201);
      expect(executePrice).toHaveBeenLastCalledWith(binding, "createPrice", input);
    }
    expect(
      (
        await priceManagementWrite(
          request("PATCH", { expectedState: state, amount: maximum }),
          "prices",
          ["9"],
        )
      ).status,
    ).toBe(200);
    expect(executePrice).toHaveBeenLastCalledWith(binding, "editPrice", {
      id: 9,
      expectedState: state.toUpperCase(),
      amount: maximum,
    });
    expect(
      (await priceManagementWrite(request("DELETE", { expectedState: state }), "prices", ["9"]))
        .status,
    ).toBe(200);
    expect(executePrice).toHaveBeenLastCalledWith(binding, "removePrice", {
      id: 9,
      expectedState: state.toUpperCase(),
    });
  });
  it("rejects wrong scope, absent operation, unapproved route and origin without writer access", async () => {
    authorize(["catalog.prices.create", "catalog.prices.list.read"]);
    expect((await priceManagementWrite(request("POST", fixed), "prices", [])).status).toBe(403);
    expect(
      (
        await priceManagementWrite(
          request("PATCH", { expectedState: state, amount: maximum }),
          "prices",
          ["9"],
        )
      ).status,
    ).toBe(403);
    expect(
      (await priceManagementWrite(request("POST", list, "https://example.invalid"), "prices", []))
        .status,
    ).toBe(403);
    expect(
      (await priceManagementWrite(request("POST", list), "prices", ["9", "move"])).status,
    ).toBe(404);
    vi.mocked(priceWritesEnabled).mockReturnValue(false);
    expect((await priceManagementWrite(request("POST", list), "prices", [])).status).toBe(404);
    expect(getGuardedAdministration).not.toHaveBeenCalled();
  });
  it("bounds the exact UTF-8 envelope, rejects client IDs and unknown payload fields", async () => {
    const overhead = Buffer.byteLength(JSON.stringify({ ...list, amount: "" }));
    const amount = "0".repeat(priceRequestBytes - overhead);
    expect(
      (await priceManagementWrite(request("POST", { ...list, amount }), "prices", [])).status,
    ).toBe(201);
    expect(executePrice).toHaveBeenLastCalledWith(binding, "createPrice", { ...list, amount: "0" });
    executePrice.mockClear();
    for (const input of [
      { ...list, amount: amount + "0" },
      { ...list, id: 9 },
      { ...list, other: 9 },
    ])
      expect((await priceManagementWrite(request("POST", input), "prices", [])).status).toBe(400);
    expect(executePrice).not.toHaveBeenCalled();
  });
  it("permits matching selectors only and never trusts a client scope for edit/remove", async () => {
    authorize(["catalog.prices.list.read", "catalog.prices.update", "catalog.prices.remove"]);
    const selection = (kind: string) =>
      new NextRequest("http://localhost:3000/api/v1/staff/catalog/management/lookups?kind=" + kind);
    expect((await catalogManagementGet(selection("customers"), "lookups", [])).status).toBe(403);
    expect(lookup).not.toHaveBeenCalled();
    expect((await catalogManagementGet(selection("priceLists"), "lookups", [])).status).toBe(200);
    executePrice.mockRejectedValue(
      new (await import("@/application/services/authorization-service")).AuthorizationError(
        "NOT_FOUND",
      ),
    );
    const response = await priceManagementWrite(
      request("PATCH", { expectedState: state, amount: maximum }),
      "prices",
      ["9"],
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false, code: "NOT_FOUND" });
  });
});

describe("Price guarded transport and transaction", () => {
  it("binds exact values to each fixed procedure and reconciles lost commit acknowledgement", async () => {
    for (const [operation, data, procedure, args] of [
      ["createPrice", list, "guarded.CreatePrice", [2, 3, 4, null, maximum]],
      ["createPrice", fixed, "guarded.CreatePrice", [2, 3, null, 5, maximum]],
      [
        "editPrice",
        { id: 9, expectedState: state, amount: maximum },
        "guarded.EditPriceAmount",
        [9, state.toUpperCase(), maximum],
      ],
      [
        "removePrice",
        { id: 9, expectedState: state },
        "guarded.RemovePrice",
        [9, state.toUpperCase()],
      ],
    ] as const) {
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
          if (++calls === 1) throw Error("Synthetic lost acknowledgment");
          return result;
        }),
      };
      const admin = new GuardedAdministration(
        {} as PrismaClient,
        writer,
        new Uint8Array(32).fill(1),
        1,
      );
      await expect(admin.executePrice(binding, operation, data)).resolves.toEqual({ id: 9 });
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ sql: procedure }));
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ values: [...args] }));
      expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
      expect(writer.$transaction).toHaveBeenCalledTimes(2);
    }
  });
  it("rolls back a stale write and records the original rejection without repeating mutation", async () => {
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
          const result = await work({ $queryRaw: query });
          states.push("commit");
          return result;
        } catch (error) {
          states.push("rollback");
          throw error;
        }
      }),
    };
    const admin = new GuardedAdministration(
      {} as PrismaClient,
      writer,
      new Uint8Array(32).fill(1),
      1,
    );
    await expect(
      admin.executePrice(binding, "editPrice", { id: 9, expectedState: state, amount: maximum }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(states).toEqual(["begin", "rollback", "begin", "commit"]);
    expect(query.mock.calls[2][0].join(" ")).toContain("guarded.RecordVerifiedRejection");
    expect(query.mock.calls[2]).toContain(41);
    expect(query.mock.calls[2]).toContain("catalog.prices.update");
  });
  it("sends amount-only and removal payloads, and preserves conflict feedback", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true, data: { id: 9 } }));
    vi.stubGlobal("fetch", fetch);
    await writePrice("createPrice", list);
    await writePrice("editPrice", { id: 9, expectedState: state, amount: maximum });
    await writePrice("removePrice", { id: 9, expectedState: state });
    expect(
      fetch.mock.calls.map(([url, init]) => [url, init.method, JSON.parse(init.body)]),
    ).toEqual([
      ["/api/v1/staff/catalog/management/prices", "POST", list],
      [
        "/api/v1/staff/catalog/management/prices/9",
        "PATCH",
        { expectedState: state, amount: maximum },
      ],
      ["/api/v1/staff/catalog/management/prices/9", "DELETE", { expectedState: state }],
    ]);
    fetch.mockResolvedValue(Response.json({ ok: false, code: "CONFLICT" }, { status: 409 }));
    expect(
      await writePrice("editPrice", { id: 9, expectedState: state, amount: maximum }),
    ).toMatchObject({ ok: false, code: "conflict" });
  });
});

describe("Price read projections and exact deployment draft", () => {
  it("uses the current fixed price then list fallback and leaves the previous quote snapshot intact", () => {
    const catalog: OrderCatalog = {
      customers: [],
      products: [],
      variants: [],
      units: [],
      prices: [
        { variantId: 2, unitId: "pack", priceList: "retail", amount: "9007199254740993" },
        { variantId: 2, unitId: "pack", customerId: 5, amount: "0" },
      ],
      batches: [],
      policy: {
        orderPrefix: "ORD",
        invoicePrefix: "INV",
        combination: "stack",
        sellerDiscountLimitBps: 0,
        finalOfferLimitBps: 0,
        taxes: [],
        charges: [],
      },
    };
    const customer = { id: 5, priceList: "retail" } as const;
    const snapshot = priceUnit(catalog, customer, 2, "pack");
    expect(snapshot).toEqual({ price: "0", priceSource: "fixed" });
    catalog.prices[1].amount = maximum;
    expect(priceUnit(catalog, customer, 2, "pack")).toEqual({
      price: maximum,
      priceSource: "fixed",
    });
    catalog.prices.splice(1, 1);
    expect(priceUnit(catalog, customer, 2, "pack")).toEqual({
      price: "9007199254740993",
      priceSource: "list",
    });
    catalog.prices.splice(0, 1);
    expect(priceUnit(catalog, customer, 2, "pack")).toBeNull();
    expect(snapshot).toEqual({ price: "0", priceSource: "fixed" });
  });
  it("uses one scoped detail read with exact canonical amount and two bounded queries per selector", async () => {
    const statements: Prisma.Sql[] = [];
    const reader = new SqlServerCatalogManagementReader({
      $queryRaw<T>(statement: Prisma.Sql) {
        statements.push(statement);
        return Promise.resolve((statement.sql.includes("COUNT(*)") ? [{ total: 0 }] : []) as T);
      },
    });
    await reader.detail.prices(9, "customer");
    expect(statements[0].sql).toContain("HASHBYTES('SHA2_256'");
    expect(statements[0].sql).toContain("CONVERT(varchar(20),pp.amount)");
    expect(statements[0].sql).not.toContain("dbo.price_lists");
    expect(statements[0].sql).toContain("pp.customer_id IS NOT NULL");
    for (const kind of ["priceLists", "customers"])
      await reader.lookup(
        catalogManagementLookupQuery.parse({ kind, search: "x", page: "2", pageSize: "25" }),
      );
    expect(statements).toHaveLength(5);
    expect(statements[1].sql).toContain("OFFSET");
    expect(statements[2].sql).toContain("COUNT(*)");
    expect(statements[3].sql).toContain("OFFSET");
    expect(statements[4].sql).toContain("COUNT(*)");
  });
  it("pins exact definitions, prior receipt IDs, and indexed lock order with no business DDL", () => {
    const dir = "docs/migrations/drafts/";
    const bytes = readFileSync(dir + "PRICE-API-001.manifest.json");
    const manifest = JSON.parse(bytes.toString());
    const prior = JSON.parse(readFileSync(dir + "VARIANT-CONVERSION-001.manifest.json", "utf8"));
    const sql = readFileSync(dir + "PRICE-API-001.sql", "utf8");
    expect(sql).toContain(createHash("sha256").update(bytes).digest("hex"));
    const definitions = [...sql.matchAll(/EXEC sys\.sp_executesql N'((?:[^']|'')*)';/g)].map((m) =>
      m[1].replaceAll("''", "'"),
    );
    expect(definitions).toHaveLength(5);
    expect(manifest.priorModuleHashes).toEqual(prior.postModuleHashes);
    expect(manifest.receiptConstraint.before).toEqual(prior.receiptConstraint.after);
    expect(manifest.receiptRead.before).toEqual(prior.receiptRead.after);
    const names = ["CreatePrice", "EditPriceAmount", "RemovePrice"];
    for (const name of names) {
      const d = definitions.find((d) => d.startsWith("CREATE PROCEDURE guarded." + name))!;
      const locks = [
        "EXEC guarded.LockBoundary 1",
        "INDEX(PK_units)",
        "INDEX(PK_product_variants)",
        "INDEX(UQ_variant_units_variant_id_unit_id)",
        "INDEX(UX_price_list)",
        "INDEX(UX_price_customer)",
      ];
      expect(
        locks.map((x) => d.indexOf(x)).every((n, i, a) => n >= 0 && (i === 0 || n > a[i - 1])),
      ).toBe(true);
      expect(d).toContain("catalog.prices.list.read");
      expect(d).toContain("catalog.prices.customer.read");
      expect(d).toContain("INSERT dbo.authorization_audit");
      expect(d).toContain("EXEC guarded.WriteReceipt");
      expect(d).not.toMatch(/active\s*=\s*1(?!\d)/);
    }
    for (const d of definitions) {
      const name = d.match(/PROCEDURE guarded\.(\w+)/)![1];
      expect(
        createHash("sha256")
          .update(d.trim().replace(/^ALTER PROCEDURE/, "CREATE PROCEDURE"), "utf16le")
          .digest("hex")
          .toUpperCase(),
      ).toBe(manifest.postModuleHashes[name]);
    }
    expect(sql.match(/^\s*GRANT[^;]+;/gm)?.map((s) => s.trim())).toEqual(
      names.map(
        (n) => "GRANT EXECUTE ON OBJECT::guarded." + n + " TO [ProductFlow_GuardedExecutor];",
      ),
    );
    expect(sql).not.toMatch(/(?:ALTER|CREATE|DROP) TABLE dbo\.product_prices/i);
    expect(definitions[1]).toContain(
      "UPDATE dbo.product_prices SET amount=@price WHERE id=@price_id",
    );
    expect(definitions[2]).toContain("DELETE dbo.product_prices WHERE id=@price_id");
  });
});
