import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Prisma, PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import {
  supplierWriteActions,
  supplierWriteSchemas,
  supplierRequestBytes,
  supplierManagementQuery,
  supplierLookupQuery,
} from "@/application/validation/supplier-management";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import { currentAuthorization } from "@/server/authorization/current";
import { getGuardedAdministration } from "@/server/composition/application-authentication";
import { createCatalogManagementReader } from "@/server/composition/catalog-management";
import { supplierManagementEnabled } from "@/server/config/supplier-writes";
import { supplierManagementWrite } from "@/server/catalog/category-http";
import { catalogManagementGet } from "@/server/catalog/management-http";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { SqlServerCatalogManagementReader } from "@/infrastructure/persistence/repositories/sql-server/catalog-management-reader";
import { writeSupplier, catalogManagementApi } from "@/features/catalog/catalog-management-api";
import {
  DELETE,
  POST,
  PATCH,
} from "@/app/api/v1/staff/catalog/management/[view]/[[...selection]]/route";

vi.mock("@/server/config/supplier-writes", () => ({ supplierManagementEnabled: vi.fn() }));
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
const binding = { accountId: 7, sessionReference: "synthetic-session" },
  state = "a".repeat(64);
const create = {
  code: "SYN-001",
  name: "  SYNTHETIC Supplier ",
  contactName: " Case Person ",
  phone: "09123456789",
  email: "Case.Local@EXAMPLE.INVALID",
  titleFa: " \u0643\u064a\u06a9\u06cc ",
  titleEn: " Supplier Name ",
};
const normalized = {
  code: "SYN-001",
  name: "synthetic supplier",
  contactName: "Case Person",
  phone: "+989123456789",
  email: "Case.Local@example.invalid",
  titleFa: "\u0643\u064a\u06a9\u06cc",
  titleEn: "supplier name",
};
const executeSupplier = vi.fn(),
  listSuppliers = vi.fn(),
  supplierDetail = vi.fn(),
  lookupSuppliers = vi.fn();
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
function req(method: string, path: string, body?: unknown, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/v1/staff/catalog/management/" + path, {
    method,
    headers: { origin, host: "localhost:3000", "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(supplierManagementEnabled).mockReturnValue(true);
  authorize(["catalog.suppliers.read", ...Object.values(supplierWriteActions)]);
  executeSupplier.mockResolvedValue({ id: 9 });
  vi.mocked(getGuardedAdministration).mockResolvedValue({
    sessions: { administrativeBinding: vi.fn().mockResolvedValue(binding) },
    guardedAdministration: { executeSupplier },
  } as unknown as Awaited<ReturnType<typeof getGuardedAdministration>>);
  listSuppliers.mockResolvedValue({ items: [], total: 0 });
  supplierDetail.mockResolvedValue({
    ...normalized,
    id: 9,
    active: true,
    expectedState: state.toUpperCase(),
  });
  lookupSuppliers.mockResolvedValue({
    items: [{ id: 9, code: "SYN-001", label: "Supplier" }],
    total: 1,
  });
  vi.mocked(createCatalogManagementReader).mockResolvedValue({
    listSuppliers,
    supplierDetail,
    lookupSuppliers,
  } as unknown as Awaited<ReturnType<typeof createCatalogManagementReader>>);
});
afterEach(() => vi.unstubAllGlobals());

describe("approved Supplier validation and authority", () => {
  it("normalizes the exact approved metadata while preserving case and Unicode spelling", () => {
    expect(supplierWriteSchemas.createSupplier.parse(create)).toEqual(normalized);
    expect(supplierWriteSchemas.createSupplier.parse({ code: "Case", name: "x" })).toEqual({
      code: "Case",
      name: "x",
    });
    expect(
      supplierWriteSchemas.createSupplier.parse({
        code: "case",
        name: "x",
        contactName: "",
        phone: "",
        email: "",
        titleFa: " ",
        titleEn: null,
      }),
    ).toEqual({
      code: "case",
      name: "x",
      contactName: null,
      phone: null,
      email: null,
      titleFa: null,
      titleEn: null,
    });
    expect(
      supplierWriteSchemas.editSupplier.parse({ id: 9, expectedState: state, name: "x" }),
    ).toEqual({ id: 9, expectedState: state.toUpperCase(), name: "x" });
    expect(
      supplierWriteSchemas.editSupplier.parse({
        id: 9,
        expectedState: state,
        name: "x",
        email: null,
      }),
    ).toHaveProperty("email", null);
  });
  it("rejects immutable identity or lifecycle in metadata, excessive lengths and invalid contact inputs", () => {
    for (const bad of [
      { code: " A" },
      { code: "A " },
      { code: "x".repeat(61) },
      { name: " " },
      { name: "x".repeat(161) },
      { contactName: "x".repeat(101) },
      { phone: "+0123" },
      { phone: "+1234567890123456" },
      { email: "bad@" },
      { titleFa: "x".repeat(161) },
      { id: 1 },
      { active: false },
    ])
      expect(supplierWriteSchemas.createSupplier.safeParse({ ...create, ...bad }).success).toBe(
        false,
      );
    for (const field of [
      "code",
      "active",
      "expectedRevision",
      "productId",
      "supplierId",
      "batchNumber",
    ])
      expect(
        supplierWriteSchemas.editSupplier.safeParse({
          id: 9,
          expectedState: state,
          name: "x",
          [field]: 1,
        }).success,
      ).toBe(false);
    expect(
      supplierWriteSchemas.archiveSupplier.safeParse({ id: 9, expectedState: state, active: false })
        .success,
    ).toBe(false);
    expect(
      supplierWriteSchemas.restoreSupplier.safeParse({ id: 9, expectedState: "bad" }).success,
    ).toBe(false);
  });
  it("dispatches the exact create edit archive and restore routes without exposing a physical delete", async () => {
    const params = (selection?: string[]) => ({
      params: Promise.resolve({ view: "suppliers", selection }),
    });
    expect((await POST(req("POST", "suppliers", create), params())).status).toBe(201);
    expect(executeSupplier).toHaveBeenLastCalledWith(binding, "createSupplier", normalized);
    expect(
      (
        await PATCH(
          req("PATCH", "suppliers/9", { name: "updated", expectedState: state, phone: null }),
          params(["9"]),
        )
      ).status,
    ).toBe(200);
    expect(executeSupplier).toHaveBeenLastCalledWith(binding, "editSupplier", {
      id: 9,
      name: "updated",
      expectedState: state.toUpperCase(),
      phone: null,
    });
    for (const [route, op] of [
      ["archive", "archiveSupplier"],
      ["restore", "restoreSupplier"],
    ] as const) {
      expect(
        (
          await POST(
            req("POST", "suppliers/9/" + route, { expectedState: state }),
            params(["9", route]),
          )
        ).status,
      ).toBe(200);
      expect(executeSupplier).toHaveBeenLastCalledWith(binding, op, {
        id: 9,
        expectedState: state.toUpperCase(),
      });
    }
    expect(
      (await DELETE(req("DELETE", "suppliers/9", { expectedState: state }), params(["9"]))).status,
    ).toBe(405);
  });
  it("rejects route misuse missing independent actions cross origin and absent Supplier read", async () => {
    authorize(["catalog.suppliers.create"]);
    expect(
      (await supplierManagementWrite(req("POST", "suppliers", create), "suppliers", [])).status,
    ).toBe(403);
    authorize(["catalog.suppliers.read", "catalog.suppliers.create"]);
    for (const path of ["archive", "restore"])
      expect(
        (
          await supplierManagementWrite(
            req("POST", "suppliers/9/" + path, { expectedState: state }),
            "suppliers",
            ["9", path],
          )
        ).status,
      ).toBe(403);
    expect(
      (
        await supplierManagementWrite(
          req("PATCH", "suppliers/9", { expectedState: state, name: "x" }),
          "suppliers",
          ["9"],
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await supplierManagementWrite(
          req("POST", "suppliers", create, "https://other.invalid"),
          "suppliers",
          [],
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await supplierManagementWrite(req("POST", "suppliers/9/delete", {}), "suppliers", [
          "9",
          "delete",
        ])
      ).status,
    ).toBe(404);
    vi.mocked(supplierManagementEnabled).mockReturnValue(false);
    expect(
      (await supplierManagementWrite(req("POST", "suppliers", create), "suppliers", [])).status,
    ).toBe(404);
    expect(getGuardedAdministration).not.toHaveBeenCalled();
  });
  it("enforces 4096 UTF-8 bytes before composition and rejects client-assigned IDs", async () => {
    const base = { code: "SYN-1", name: "\u06a9" };
    const padding = " ".repeat(supplierRequestBytes - Buffer.byteLength(JSON.stringify(base)));
    expect(
      (
        await supplierManagementWrite(
          req("POST", "suppliers", { ...base, name: padding + base.name }),
          "suppliers",
          [],
        )
      ).status,
    ).toBe(201);
    expect(executeSupplier).toHaveBeenLastCalledWith(binding, "createSupplier", base);
    executeSupplier.mockClear();
    expect(
      (
        await supplierManagementWrite(
          req("POST", "suppliers", { ...base, name: padding + " " + base.name }),
          "suppliers",
          [],
        )
      ).status,
    ).toBe(400);
    expect(
      (await supplierManagementWrite(req("POST", "suppliers", { ...base, id: 9 }), "suppliers", []))
        .status,
    ).toBe(400);
    expect(executeSupplier).not.toHaveBeenCalled();
  });
  it("protects management contacts and active-only minimal lookup before reading SQL", async () => {
    authorize(["catalog.suppliers.create"]);
    for (const [path, view, selection] of [
      ["suppliers", "suppliers", []],
      ["suppliers/9", "suppliers", ["9"]],
      ["lookups?kind=suppliers", "lookups", []],
    ] as const)
      expect((await catalogManagementGet(req("GET", path), view, [...selection])).status).toBe(403);
    expect(createCatalogManagementReader).not.toHaveBeenCalled();
    authorize(["catalog.suppliers.read"]);
    expect(
      (await catalogManagementGet(req("GET", "suppliers?active=false&page=2"), "suppliers", []))
        .status,
    ).toBe(200);
    expect(listSuppliers).toHaveBeenCalledWith(
      expect.objectContaining({ active: "false", page: 2 }),
    );
    expect((await catalogManagementGet(req("GET", "suppliers/9"), "suppliers", ["9"])).status).toBe(
      200,
    );
    expect(supplierDetail).toHaveBeenCalledWith(9);
    const lookup = await catalogManagementGet(req("GET", "lookups?kind=suppliers"), "lookups", []);
    expect(lookup.status).toBe(200);
    expect(await lookup.json()).toMatchObject({
      ok: true,
      data: { items: [{ id: 9, code: "SYN-001", label: "Supplier" }] },
    });
    expect(createCatalogManagementReader).toHaveBeenLastCalledWith(true);
    expect(
      (await catalogManagementGet(req("GET", "lookups?kind=suppliers&kind=units"), "lookups", []))
        .status,
    ).toBe(400);
    expect(
      (await catalogManagementGet(req("GET", "suppliers?active=no"), "suppliers", [])).status,
    ).toBe(400);
    vi.mocked(supplierManagementEnabled).mockReturnValue(false);
    expect((await catalogManagementGet(req("GET", "suppliers"), "suppliers", [])).status).toBe(404);
  });
});

describe("guarded Supplier bindings and projections", () => {
  it("binds exact values and omission flags to four procedure identities and reconciles original lost acknowledgment", async () => {
    for (const [operation, data, procedure, args] of [
      [
        "createSupplier",
        create,
        "guarded.CreateSupplier",
        [
          normalized.code,
          normalized.name,
          normalized.contactName,
          normalized.phone,
          normalized.email,
          normalized.titleFa,
          normalized.titleEn,
        ],
      ],
      [
        "editSupplier",
        { id: 9, expectedState: state, name: "x", contactName: null, titleEn: "NEW" },
        "guarded.EditSupplierMetadata",
        [
          9,
          state.toUpperCase(),
          "x",
          true,
          null,
          false,
          null,
          false,
          null,
          false,
          null,
          true,
          "new",
        ],
      ],
      [
        "archiveSupplier",
        { id: 9, expectedState: state },
        "guarded.ArchiveSupplier",
        [9, state.toUpperCase()],
      ],
      [
        "restoreSupplier",
        { id: 9, expectedState: state },
        "guarded.RestoreSupplier",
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
      await expect(admin.executeSupplier(binding, operation, data)).resolves.toEqual({ id: 9 });
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ sql: procedure }));
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ values: [...args] }));
      expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
      expect(writer.$transaction).toHaveBeenCalledTimes(2);
    }
  });
  it("rolls back stale lifecycle mutation and binds only the verified rejection receipt", async () => {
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
    await expect(
      admin.executeSupplier(binding, "archiveSupplier", { id: 9, expectedState: state }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(states).toEqual(["begin", "rollback", "begin", "commit"]);
    expect(query.mock.calls[2][0].join(" ")).toContain("guarded.RecordVerifiedRejection");
    expect(query.mock.calls[2]).toContain(45);
    expect(query.mock.calls[2]).toContain("catalog.suppliers.archive");
  });
  it("uses the same bounded management predicate and minimal active lookup with no contact disclosure", async () => {
    const statements: Prisma.Sql[] = [];
    const reader = new SqlServerCatalogManagementReader(
      {
        $queryRaw<T>(statement: Prisma.Sql) {
          statements.push(statement);
          return Promise.resolve((statement.sql.includes("COUNT(*)") ? [{ total: 0 }] : []) as T);
        },
      },
      "fa",
    );
    await reader.listSuppliers(
      supplierManagementQuery.parse({ active: "false", search: "shared", page: "2" }),
    );
    expect(statements[0].sql).toContain("s.contact_name AS contactName");
    expect(statements[0].sql).toContain("s.active = ?");
    expect(statements[1].sql).toContain("s.active = ?");
    expect(statements[0].sql).toContain("s.title_fa AS titleFa");
    expect(statements[0].sql).toContain("OFFSET");
    await reader.supplierDetail(9);
    expect(statements[2].sql).toContain("HASHBYTES('SHA2_256'");
    await reader.lookupSuppliers(
      supplierLookupQuery.parse({ kind: "suppliers", search: "shared" }),
    );
    expect(statements).toHaveLength(5);
    for (const statement of statements.slice(3)) {
      expect(statement.sql).toContain("s.active = 1");
      expect(statement.sql).not.toMatch(/contact_name|s\.email|s\.phone/);
    }
    expect(statements[3].sql).toContain(" AS label");
    expect(statements[3].sql).not.toContain(" AS titleFa");
  });
  it("uses independent client paths without duplicated body identity and retains error feedback", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true, data: { id: 9 } }));
    vi.stubGlobal("fetch", fetch);
    await writeSupplier("createSupplier", create);
    await writeSupplier("editSupplier", { id: 9, expectedState: state, name: "new" });
    await writeSupplier("archiveSupplier", { id: 9, expectedState: state });
    await writeSupplier("restoreSupplier", { id: 9, expectedState: state });
    expect(
      fetch.mock.calls.map(([url, init]) => [url, init.method, JSON.parse(init.body)]),
    ).toEqual([
      ["/api/v1/staff/catalog/management/suppliers", "POST", create],
      [
        "/api/v1/staff/catalog/management/suppliers/9",
        "PATCH",
        { expectedState: state, name: "new" },
      ],
      ["/api/v1/staff/catalog/management/suppliers/9/archive", "POST", { expectedState: state }],
      ["/api/v1/staff/catalog/management/suppliers/9/restore", "POST", { expectedState: state }],
    ]);
    fetch.mockResolvedValue(Response.json({ ok: false, code: "CONFLICT" }, { status: 409 }));
    expect(await writeSupplier("archiveSupplier", { id: 9, expectedState: state })).toMatchObject({
      ok: false,
      code: "conflict",
    });
    fetch.mockResolvedValue(Response.json({ ok: true, data: { items: [], total: 0 } }));
    await catalogManagementApi.supplierLookup("x");
    expect(fetch.mock.calls.at(-1)?.[0]).toContain("/lookups?kind=suppliers");
  });
  it("pins exact new receipt mappings binary supplier uniqueness metadata privacy and minimal grants", () => {
    const root = "docs/migrations/drafts/",
      bytes = readFileSync(root + "SUPPLIER-API-001.manifest.json"),
      manifest = JSON.parse(bytes.toString()),
      prior = JSON.parse(readFileSync(root + "PRICE-API-001.manifest.json", "utf8"));
    const ddl = readFileSync(root + "SUPPLIER-API-001.sql", "utf8");
    expect(ddl).toContain(createHash("sha256").update(bytes).digest("hex"));
    const modules = [...ddl.matchAll(/EXEC sys\.sp_executesql N'((?:[^']|'')*)';/g)].map((m) =>
      m[1].replaceAll("''", "'"),
    );
    expect(modules).toHaveLength(6);
    expect(manifest.priorModuleHashes).toEqual(prior.postModuleHashes);
    expect(manifest.receiptConstraint.before).toEqual(prior.receiptConstraint.after);
    expect(manifest.receiptRead.before).toEqual(prior.receiptRead.after);
    expect(manifest.receiptConstraint.after).toEqual([
      ...prior.receiptConstraint.after,
      43,
      44,
      45,
      46,
    ]);
    expect(manifest.receiptRead.after).toEqual([...prior.receiptRead.after, 43, 44, 45, 46]);
    expect(ddl).toContain("code nvarchar(60) COLLATE Latin1_General_100_BIN2 NOT NULL");
    expect(ddl).toContain("CONSTRAINT UQ_suppliers_code UNIQUE(code)");
    expect(ddl.match(/^\s*CREATE TABLE dbo\.\w+/gm)?.map((s) => s.trim())).toEqual([
      "CREATE TABLE dbo.suppliers",
    ]);
    expect(ddl).not.toMatch(
      /DELETE dbo\.suppliers|ALTER TABLE dbo\.inventory_batches|CREATE TABLE dbo\.purchase/,
    );
    for (const d of modules) {
      const name = d.match(/PROCEDURE guarded\.(\w+)/)![1];
      expect(
        createHash("sha256")
          .update(d.trim().replace(/^ALTER PROCEDURE/, "CREATE PROCEDURE"), "utf16le")
          .digest("hex")
          .toUpperCase(),
      ).toBe(manifest.postModuleHashes[name]);
      if (d.startsWith("CREATE PROCEDURE")) {
        expect(d).toContain("EXEC guarded.LockBoundary 1");
        expect(d).toContain("catalog.suppliers.read");
        expect(d).toContain("EXEC guarded.WriteReceipt");
        const delta = d.slice(
          d.indexOf("DECLARE @delta"),
          d.indexOf("INSERT dbo.authorization_audit"),
        );
        expect(delta).not.toMatch(/@contact_name\s+AS|@phone\s+AS|@email\s+AS|@name\s+AS/);
      }
    }
    expect(modules[0]).toContain("UPDLOCK,HOLDLOCK,INDEX(UQ_suppliers_code)");
    expect(modules[1]).toContain("XLOCK,HOLDLOCK,INDEX(PK_suppliers)");
    expect(ddl.match(/^\s*GRANT[^;]+;/gm)?.map((s) => s.trim())).toEqual([
      "GRANT SELECT ON OBJECT::dbo.suppliers TO [ProductFlow_Runtime];",
      ...["CreateSupplier", "EditSupplierMetadata", "ArchiveSupplier", "RestoreSupplier"].map(
        (n) => "GRANT EXECUTE ON OBJECT::guarded." + n + " TO [ProductFlow_GuardedExecutor];",
      ),
    ]);
    expect(manifest.post).toEqual({
      permissions: 63,
      actions: 74,
      rolePermissions: 87,
      endpoints: 42,
    });
    expect(manifest.endpoints).toHaveLength(6);
    expect(manifest.sharedLookup.id).toBe(12);
  });
});
