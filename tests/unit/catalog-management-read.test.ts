import { type Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import {
  AuthorizationError,
  type AuthorizationContext,
} from "@/application/services/authorization-service";
import { requireCatalogManagementRead } from "@/application/services/catalog-management-read";
import {
  catalogManagementLookupQuery,
  catalogManagementQueries,
} from "@/application/validation/catalog-management";
import { AccountType } from "@/domain/entities/account";
import { catalogManagementApi } from "@/features/catalog/catalog-management-api";
import { SqlServerCatalogManagementReader } from "@/infrastructure/persistence/repositories/sql-server/catalog-management-reader";
import { catalogManagementGet } from "@/server/catalog/management-http";
import { currentAuthorization } from "@/server/authorization/current";
import { createCatalogManagementReader } from "@/server/composition/catalog-management";
import { primaryDevelopmentSqlSelected } from "@/server/config/isolated-sql-server";

vi.mock("@/server/authorization/current", () => ({ currentAuthorization: vi.fn() }));
vi.mock("@/server/authorization/identity", () => ({ getCurrentIdentity: vi.fn() }));
vi.mock("@/server/composition/catalog-management", () => ({
  createCatalogManagementReader: vi.fn(),
}));
vi.mock("@/server/config/isolated-sql-server", () => ({ primaryDevelopmentSqlSelected: vi.fn() }));

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
function actor(actions: AuthorizationAction[]): AuthorizationContext {
  return {
    user: {
      id: 1,
      name: "Synthetic Staff",
      mobile: "",
      accountType: AccountType.STAFF,
      isSuperAdmin: true,
      isActive: true,
      roles: [],
    },
    grants: new Set(),
    actions: new Set(actions),
  };
}
const management = ["staff.enter", "catalog.management.read"] as const;

function captureQueries() {
  const statements: Prisma.Sql[] = [];
  const client = {
    $queryRaw<T>(statement: Prisma.Sql | TemplateStringsArray): Promise<T> {
      if (!("sql" in statement)) throw new Error("Expected composed management SQL");
      statements.push(statement);
      return Promise.resolve((statement.sql.includes("COUNT(*)") ? [{ total: 25 }] : []) as T);
    },
  };
  return { client, statements };
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("catalog management read authorization", () => {
  it("denies seller catalog grants and unregistered actions even for Super Admin", () => {
    expect(() =>
      requireCatalogManagementRead(actor(["staff.enter", "catalog.select", "catalog.present"])),
    ).toThrow("FORBIDDEN");
    const customer = actor([...management]);
    expect(() =>
      requireCatalogManagementRead({
        ...customer,
        user: { ...customer.user, accountType: AccountType.CUSTOMER },
      }),
    ).toThrow("FORBIDDEN");
  });

  it("derives price scope from independent actions and denies caller expansion", () => {
    const list = actor([...management, "catalog.prices.list.read"]);
    expect(requireCatalogManagementRead(list, "prices")).toBe("list");
    expect(() => requireCatalogManagementRead(list, "prices", "customer")).toThrow("FORBIDDEN");
    expect(() => requireCatalogManagementRead(actor([...management]), "prices")).toThrow(
      "FORBIDDEN",
    );
    expect(
      requireCatalogManagementRead(
        actor([...management, "catalog.prices.list.read", "catalog.prices.customer.read"]),
        "prices",
      ),
    ).toBe("both");
  });
});

describe("SQL catalog management reads", () => {
  it("composes all five grid predicates and counts before selecting a stable page", async () => {
    const { client, statements } = captureQueries();
    const reader = new SqlServerCatalogManagementReader(client);
    const common = { page: "3", pageSize: "10", search: "X%_[" };
    const results = await Promise.all([
      reader.list.categories(
        catalogManagementQueries.categories.parse({ ...common, parent: "root" }),
      ),
      reader.list.products(
        catalogManagementQueries.products.parse({
          ...common,
          categoryId: "7",
          categoryScope: "descendants",
          published: "false",
        }),
      ),
      reader.list.variants(
        catalogManagementQueries.variants.parse({ ...common, productId: "5", baseUnitId: "2" }),
      ),
      reader.list.units(
        catalogManagementQueries.units.parse({
          ...common,
          maxDecimals: "0",
          sortBy: "id",
          sortOrder: "desc",
        }),
      ),
      reader.list.prices(
        catalogManagementQueries.prices.parse({ ...common, sortBy: "amount" }),
        "list",
      ),
    ]);
    expect(results).toEqual(
      Array(5).fill({ items: [], total: 25, page: 3, pageSize: 10, totalPages: 3 }),
    );
    expect(statements).toHaveLength(10);
    const checks = [
      "c.parent_id IS NULL",
      "c.hierarchy_path.IsDescendantOf(root.hierarchy_path) = 1",
      "v.product_id = ?",
      "u.max_decimals = ?",
      "pp.price_list_id IS NOT NULL AND pp.customer_id IS NULL",
    ];
    for (const [index, predicate] of checks.entries()) {
      const [data, count] = statements.slice(index * 2, index * 2 + 2);
      expect(data.sql).toContain(predicate);
      expect(count.sql).toContain(predicate);
      expect(data.sql).not.toMatch(/title_fa|title_en/);
      expect(data.values.slice(-2)).toEqual([20, 10]);
      expect(count.values).toEqual(data.values.slice(0, -2));
      expect(count.values).toContain("%x~%~_~[%");
      expect(count.sql).not.toContain("OFFSET");
    }
    expect(statements[2].sql).not.toContain("p.description");
    expect(statements[6].sql).toContain("ORDER BY  u.id DESC");
    expect(statements[6].sql).not.toContain("u.id ASC");
    expect(statements[8].sql).toContain("pp.amount ASC");
    expect(statements[8].sql).toContain("CONVERT(varchar(20), pp.amount)");
    expect(statements[8].sql).not.toContain("dbo.customers");
  });

  it("uses allowlisted title collations only in enabled mode and bounds lookup results", async () => {
    const { client, statements } = captureQueries();
    const reader = new SqlServerCatalogManagementReader(client, "fa");
    await reader.lookup(catalogManagementLookupQuery.parse({ kind: "categories", search: "كالا" }));
    expect(statements[0].sql).toContain("Persian_100_CI_AS");
    expect(statements[0].sql).toContain("c.title_fa AS titleFa, c.title_en AS titleEn");
    expect(statements[0].sql).toContain("STRING_AGG");
    expect(statements[0].sql).toContain("WHEN");
    expect(statements[0].values).toContain("%کالا%");
    expect(statements[1].sql).not.toContain("STRING_AGG");
    expect(statements[0].values.slice(-2)).toEqual([0, 10]);
  });

  it("applies the same price isolation to detail and leaves customer fields out of list-only SQL", async () => {
    const { client, statements } = captureQueries();
    const reader = new SqlServerCatalogManagementReader(client);
    await expect(reader.detail.prices(4, "list")).resolves.toBeNull();
    await expect(reader.detail.prices(4, "customer")).resolves.toBeNull();
    expect(statements[0].sql).toContain("pp.customer_id IS NULL");
    expect(statements[0].sql).not.toContain("dbo.customers");
    expect(statements[1].sql).toContain("pp.price_list_id IS NULL");
    expect(statements[1].sql).not.toContain("dbo.price_lists");
    expect(statements[1].sql).not.toMatch(/c.mobile|c.debt|c.credit_limit/);
  });

  it("loads the exact Unit expected-state token in one bounded detail statement", async () => {
    const { client, statements } = captureQueries();
    const reader = new SqlServerCatalogManagementReader(client);
    await expect(reader.detail.units(9)).resolves.toBeNull();
    expect(statements).toHaveLength(1);
    const statement = statements[0];
    expect(statement.sql).toContain("HASHBYTES('SHA2_256'");
    expect(statement.sql).toContain(
      "u.id AS id,u.code AS code,u.label AS label,u.max_decimals AS maxDecimals",
    );
    expect(statement.sql).toContain("FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES");
    expect(statement.sql).toContain("FROM dbo.units u");
    expect(statement.values).toContain(9);
    expect(statement.sql).not.toMatch(/variant_units|product_prices|order_items|COUNT\(\*\)/);
  });
});

describe("catalog management GET boundary", () => {
  const request = (search = "") =>
    new NextRequest("http://localhost/api/v1/staff/catalog/management/prices" + search);

  it("rejects disabled targets and unauthorized or malformed requests before composition", async () => {
    vi.mocked(primaryDevelopmentSqlSelected).mockReturnValueOnce(false).mockReturnValue(true);
    vi.mocked(currentAuthorization)
      .mockRejectedValueOnce(new AuthorizationError("UNAUTHENTICATED"))
      .mockResolvedValue(actor([...management, "catalog.prices.list.read"]));
    expect((await catalogManagementGet(request(), "prices", [])).status).toBe(404);
    expect((await catalogManagementGet(request(), "prices", [])).status).toBe(401);
    expect((await catalogManagementGet(request("?scope=customer"), "prices", [])).status).toBe(403);
    expect((await catalogManagementGet(request("?page=1&page=2"), "prices", [])).status).toBe(400);
    expect(
      (await catalogManagementGet(request("?sortBy=description"), "products", [])).status,
    ).toBe(400);
    expect(createCatalogManagementReader).not.toHaveBeenCalled();
  });

  it("wires a cancelable browser read through the authorized API with no client-supplied identity", async () => {
    vi.mocked(primaryDevelopmentSqlSelected).mockReturnValue(true);
    vi.mocked(currentAuthorization).mockResolvedValue(
      actor([...management, "catalog.prices.list.read"]),
    );
    const { client, statements } = captureQueries();
    vi.mocked(createCatalogManagementReader).mockResolvedValue(
      new SqlServerCatalogManagementReader(client),
    );
    const fetch = vi.fn(async (path: string) => {
      const response = await catalogManagementGet(
        new NextRequest("http://localhost" + path),
        "prices",
        [],
      );
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      return response;
    });
    vi.stubGlobal("fetch", fetch);
    const { signal } = new AbortController();
    await expect(
      catalogManagementApi.list("prices", { page: "3", pageSize: "10", sortBy: "amount" }, signal),
    ).resolves.toMatchObject({ ok: true, data: { total: 25, page: 3, items: [] } });
    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/staff/catalog/management/prices?page=3&pageSize=10&sortBy=amount",
      expect.objectContaining({ signal, cache: "no-store" }),
    );
    expect(statements[0].sql).toContain("pp.customer_id IS NULL");
  });
});
