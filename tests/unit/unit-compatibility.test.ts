import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { type Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import type { AuthorizationContext } from "@/application/services/authorization-service";
import { unitCompatibilityQuery } from "@/application/validation/unit-compatibility";
import { parseGridQuery } from "@/application/validation/grid-query";
import type { UnitCompatibilityRow } from "@/application/dto/unit-compatibility";
import { catalogPreviewMessages } from "@/features/catalog/catalog-preview-messages";
import { catalogManagementApi } from "@/features/catalog/catalog-management-api";
import { UnitCompatibilityGrid } from "@/features/catalog/unit-compatibility-grid";
import { SqlServerCatalogManagementReader } from "@/infrastructure/persistence/repositories/sql-server/catalog-management-reader";
import { currentAuthorization } from "@/server/authorization/current";
import { createCatalogManagementReader } from "@/server/composition/catalog-management";
import { primaryDevelopmentSqlSelected } from "@/server/config/isolated-sql-server";
import * as route from "@/app/api/v1/staff/catalog/management/unit-compatibilities/route";

vi.mock("@/server/authorization/current", () => ({ currentAuthorization: vi.fn() }));
vi.mock("@/server/authorization/identity", () => ({ getCurrentIdentity: vi.fn() }));
vi.mock("@/server/composition/catalog-management", () => ({
  createCatalogManagementReader: vi.fn(),
}));
vi.mock("@/server/config/isolated-sql-server", () => ({ primaryDevelopmentSqlSelected: vi.fn() }));
vi.mock("@/features/catalog/catalog-preview-provider", () => ({
  useCatalogPreview: () => ({ labels: catalogPreviewMessages("en"), locale: "en" }),
}));
const { captureGrid } = vi.hoisted(() => ({ captureGrid: vi.fn() }));
vi.mock("@/components/data-grid/server-data-grid", () => ({
  ServerDataGrid: (props: unknown) => {
    captureGrid(props);
    return createElement("table");
  },
}));

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const pair: UnitCompatibilityRow = {
  baseUnitId: 1,
  baseCode: "g",
  baseLabel: "gram",
  sellingUnitId: 2,
  sellingCode: "kg",
  sellingLabel: "kilogram",
};
const page = { items: [pair], total: 1, page: 1, pageSize: 10, totalPages: 1 };
const actor: AuthorizationContext = {
  user: {
    id: 1,
    name: "Synthetic Staff",
    mobile: "",
    accountType: AccountType.STAFF,
    isSuperAdmin: false,
    isActive: true,
    roles: [],
  },
  grants: new Set(),
  actions: new Set(["staff.enter", "catalog.management.read"]),
};
const path = "http://localhost:3000/api/v1/staff/catalog/management/unit-compatibilities";
function captureQueries(available = true) {
  const statements: Prisma.Sql[] = [];
  const client = {
    $queryRaw<T>(statement: Prisma.Sql | TemplateStringsArray): Promise<T> {
      if (!("sql" in statement)) throw new Error("Expected parameterized SQL");
      statements.push(statement);
      return Promise.resolve(
        (statement.sql.includes("HAS_PERMS_BY_NAME")
          ? [{ available }]
          : statement.sql.includes("COUNT(*)")
            ? [{ total: 1 }]
            : [pair]) as T,
      );
    },
  };
  return { reader: new SqlServerCatalogManagementReader(client), statements };
}
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("owner-approved compatibility read-only route", () => {
  it("uses strict allowlisted pair filters, search, stable sorting and bounded paging", async () => {
    const { reader, statements } = captureQueries();
    const query = unitCompatibilityQuery.parse({
      page: "3",
      pageSize: "10",
      search: "X%_[",
      baseUnitId: "1",
      sellingUnitId: "2",
      sortBy: "selling",
      sortOrder: "desc",
    });
    const result = await reader.listUnitCompatibilities(query);
    expect(result.items).toEqual([pair]);
    expect(statements).toHaveLength(2);
    for (const statement of statements) {
      expect(statement.sql).toContain("FROM dbo.unit_compatibilities uc");
      expect(statement.sql).toContain("JOIN dbo.units b ON b.id=uc.base_unit_id");
      expect(statement.sql).toContain("JOIN dbo.units s ON s.id=uc.selling_unit_id");
      expect(statement.sql).toContain("uc.base_unit_id = ?");
      expect(statement.sql).toContain("uc.selling_unit_id = ?");
      expect(statement.values).toContain(1);
      expect(statement.values).toContain(2);
      expect(statement.sql).not.toContain("variant_units");
      expect(statement.sql).not.toContain("base_factor");
    }
    expect(statements[0].sql).toContain("uc.base_unit_id ASC, uc.selling_unit_id ASC");
    expect(statements[0].values).toContain(20);
    expect(statements[1].sql).toContain("COUNT(*)");
    expect(statements[1].sql).not.toContain("OFFSET");
    for (const input of [
      { baseUnitId: "0" },
      { sellingUnitId: "01" },
      { sortBy: "sql" },
      { pageSize: "1000" },
      { operation: "remove" },
    ])
      expect(unitCompatibilityQuery.safeParse(input).success).toBe(false);
    expect(
      parseGridQuery(unitCompatibilityQuery, new URLSearchParams("baseUnitId=1&baseUnitId=2")).ok,
    ).toBe(false);
  });
  it("derives availability from existing schema and read permission without an activation flag", async () => {
    const { reader, statements } = captureQueries(false);
    await expect(reader.unitCompatibilityAvailable()).resolves.toBe(false);
    expect(statements[0].sql).toContain("OBJECT_ID(N'dbo.unit_compatibilities',N'U')");
    expect(statements[0].sql).toContain("HAS_PERMS_BY_NAME");
    await expect(captureQueries(true).reader.unitCompatibilityAvailable()).resolves.toBe(true);
  });
  it("denies missing authority and malformed filters before calling the repository", async () => {
    vi.mocked(primaryDevelopmentSqlSelected).mockReturnValue(true);
    vi.mocked(currentAuthorization).mockResolvedValue({
      ...actor,
      actions: new Set(["staff.enter", "catalog.select"]),
    });
    expect((await route.GET(new NextRequest(path))).status).toBe(403);
    vi.mocked(currentAuthorization).mockResolvedValue({
      ...actor,
      user: { ...actor.user, accountType: AccountType.CUSTOMER },
    });
    expect((await route.GET(new NextRequest(path))).status).toBe(403);
    vi.mocked(currentAuthorization).mockResolvedValue(actor);
    expect((await route.GET(new NextRequest(path + "?baseUnitId=0"))).status).toBe(400);
    expect(createCatalogManagementReader).not.toHaveBeenCalled();
    vi.mocked(createCatalogManagementReader).mockResolvedValue(captureQueries().reader);
    const result = await route.GET(new NextRequest(path + "?baseUnitId=1"));
    expect(result.status).toBe(200);
    expect((await result.json()).data).toEqual(page);
    expect(Object.keys(route)).toEqual(["GET"]);
  });
  it("uses the read-only shared grid with composite row keys and recoverable query failures", async () => {
    renderToStaticMarkup(createElement(UnitCompatibilityGrid));
    const props = captureGrid.mock.calls[0][0];
    expect(props.rowActions).toBeUndefined();
    expect(props.rowKey(pair)).toBe("1:2");
    expect(props.rowKey({ ...pair, baseUnitId: 2, sellingUnitId: 1 })).toBe("2:1");
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ code: "UNAVAILABLE" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ ok: true, data: page }));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    await expect(props.fetchPage(props.initialRequest, signal)).rejects.toThrow("unavailable");
    await expect(props.fetchPage(props.initialRequest, signal)).resolves.toEqual(page);
    expect(fetch.mock.calls[1][0]).toContain("unit-compatibilities?");
    expect(fetch.mock.calls[1][1]).toMatchObject({ cache: "no-store", signal });
    expect(catalogManagementApi.unitCompatibilities).toBeTypeOf("function");
  });
});

const root = "docs/migrations/drafts/";
const digest = (filename: string) =>
  createHash("sha256")
    .update(readFileSync(root + filename))
    .digest("hex");
const sql = readFileSync(root + "UNIT-COMPAT-001.sql", "utf8");
const verifier = readFileSync(root + "UNIT-COMPAT-001.owner-verify.sql", "utf8");
const maintenance = readFileSync(root + "UNIT-COMPAT-001.pair-maintenance.template.sql", "utf8");
const manifest = JSON.parse(readFileSync(root + "UNIT-COMPAT-001.manifest.json", "utf8"));
const variant = JSON.parse(readFileSync(root + "VARIANT-API-001.manifest.json", "utf8"));
const definitions = [...sql.matchAll(/EXEC sys\.sp_executesql N'((?:[^']|'')*)';/g)].map((m) =>
  m[1].replaceAll("''", "'"),
);

describe("compatibility physical deployment and owner artifact contract", () => {
  it("embeds exact approved seed mapping and preserves the pinned Variant predecessor", () => {
    for (const script of [sql, verifier]) {
      const embedded = script
        .match(/DECLARE @manifest nvarchar\(max\)=N'((?:[^']|'')*)';/)![1]
        .replaceAll("''", "'");
      expect(JSON.parse(embedded)).toEqual(manifest);
      expect(script).toContain(digest("UNIT-COMPAT-001.manifest.json"));
    }
    expect(manifest.predecessor.sqlSha256).toBe(digest("VARIANT-API-001.sql"));
    expect(manifest.predecessor.manifestSha256).toBe(digest("VARIANT-API-001.manifest.json"));
    expect(manifest.seedPairs).toEqual([
      { baseUnitId: 1, sellingUnitId: 2 },
      { baseUnitId: 1, sellingUnitId: 3 },
    ]);
    expect(manifest.conversionBaseline.nonbaseRelations).toBe(22);
    expect(manifest.receiptConstraint).toEqual(variant.receiptConstraint.after);
    expect(manifest.receiptRead).toEqual(variant.receiptRead.after);
    expect(manifest.post.foreignKeys - manifest.baseline.foreignKeys).toBe(2);
    expect(manifest.post.tables - manifest.baseline.tables).toBe(1);
    expect(manifest.post.permissions).toBe(manifest.baseline.permissions);
    expect(manifest.post.actions).toBe(manifest.baseline.actions);
    expect(manifest.post.rolePermissions).toBe(manifest.baseline.rolePermissions);
    expect(manifest.post.endpoints - manifest.baseline.endpoints).toBe(1);
    expect(manifest.runtimeReadGrant).toEqual({
      principal: "ProductFlow_Runtime",
      permission: "SELECT",
      object: "dbo.unit_compatibilities",
      approvedOn: "2026-12-19",
      member: "ProductFlow_App",
      priorReadObject: "dbo.units",
    });
    expect(sql.match(/^\s*GRANT\s+[^;]+;/gm)?.map((statement) => statement.trim()) ?? []).toEqual([
      "GRANT SELECT ON OBJECT::dbo.unit_compatibilities TO [ProductFlow_Runtime];",
    ]);
    expect(sql).toContain(
      "r.name=N'ProductFlow_Runtime' AND r.type=N'R' AND m.name=N'ProductFlow_App'",
    );
    expect(sql).toContain("dp.major_id=OBJECT_ID(N'dbo.units') AND dp.minor_id=0");
    expect(verifier).toContain("Existing restricted runtime role and Unit read grant");
    expect(verifier).toContain("major_id=OBJECT_ID(N'dbo.unit_compatibilities'))=1");
    expect(verifier).toContain(
      "grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') AND permission_name=N'SELECT' AND state=N'G'",
    );
    expect(sql).not.toMatch(
      /GRANT\s+(?:EXECUTE|INSERT|UPDATE|DELETE)|CREATE\s+(?:USER|ROLE|PROCEDURE|DATABASE)|ALTER TABLE dbo\.guarded_operation_receipts/i,
    );
    expect(sql).not.toMatch(/^\s*(?:REVOKE|DENY|ALTER ROLE)\b/im);
    expect(sql).toContain("PRIMARY KEY CLUSTERED(base_unit_id,selling_unit_id)");
    expect(sql).toContain("CHECK (base_unit_id<>selling_unit_id)");
    expect(sql).toContain("ON DELETE NO ACTION ON UPDATE NO ACTION");
    expect(sql).toContain(
      "IX_unit_compatibilities_selling_unit_id ON dbo.unit_compatibilities(selling_unit_id,base_unit_id)",
    );
    const deploymentStatements = sql.replace(/EXEC sys\.sp_executesql N'((?:[^']|'')*)';/g, "");
    expect(deploymentStatements).not.toMatch(
      /(?:INSERT|UPDATE|DELETE)\s+(?:INTO\s+|FROM\s+)?dbo\.(?:variant_units|product_variants|product_prices|order_items|units)\b/i,
    );
  });
  it("changes only Unit edit/removal module hashes and checks both new ranges before mutation", () => {
    expect(definitions).toHaveLength(2);
    const changed = Object.keys(manifest.postModuleHashes).filter(
      (name) => manifest.postModuleHashes[name] !== manifest.priorModuleHashes[name],
    );
    expect(changed).toEqual(["EditUnitMetadata", "RemoveUnusedUnit"]);
    for (const d of definitions) {
      const name = d.match(/PROCEDURE guarded\.(\w+)/)![1];
      expect(
        createHash("sha256")
          .update(d.trim().replace(/^ALTER PROCEDURE/, "CREATE PROCEDURE"), "utf16le")
          .digest("hex")
          .toUpperCase(),
      ).toBe(manifest.postModuleHashes[name]);
      expect(d).toContain("guarded.LockBoundary 1");
      expect(d).toContain("WITH (XLOCK,HOLDLOCK,INDEX(PK_units))");
      const base = d.indexOf("INDEX(PK_unit_compatibilities)) WHERE base_unit_id=@unit");
      const selling = d.indexOf(
        "INDEX(IX_unit_compatibilities_selling_unit_id)) WHERE selling_unit_id=@unit",
      );
      const mutation = d.search(/UPDATE dbo\.units|DELETE dbo\.units/);
      expect(base).toBeGreaterThan(d.indexOf("INDEX(PK_units)"));
      expect(selling).toBeGreaterThan(base);
      expect(mutation).toBeGreaterThan(selling);
      if (name === "EditUnitMetadata")
        expect(base).toBeGreaterThan(d.indexOf("IF @before_precision<>@precision"));
    }
    expect(sql.indexOf("ALTER PROCEDURE guarded.EditUnitMetadata")).toBeLessThan(
      sql.indexOf("ADD CONSTRAINT FK_unit_compatibilities_base_unit_id"),
    );
    expect(sql).toContain("IF XACT_STATE()<>0 ROLLBACK TRANSACTION");
  });
  it("makes the owner maintenance template fail closed and uses both Unit locks before pair and reference guards", () => {
    expect(maintenance).toContain("@operation varchar(6)=NULL");
    expect(maintenance).toContain("@base_unit_id int=NULL");
    expect(maintenance).toContain("@selling_unit_id int=NULL");
    expect(maintenance).toContain("@manifest_hash varchar(64)=NULL");
    expect(maintenance).toContain("OR @base_unit_id=@selling_unit_id");
    expect(maintenance).toContain("EXEC guarded.LockBoundary 1");
    const first = maintenance.indexOf("WHERE id=@first");
    const second = maintenance.indexOf("WHERE id=@second");
    const pairLock = maintenance.indexOf("INDEX(PK_unit_compatibilities)");
    expect(first).toBeLessThan(second);
    expect(second).toBeLessThan(pairLock);
    expect(maintenance).toContain("IF @present=1 THROW");
    expect(maintenance).toContain("IF @present=0 THROW");
    expect(maintenance).toContain("UQ_variant_units_variant_id_unit_id");
    expect(maintenance).toContain("IX_product_prices_variant_id");
    expect(maintenance).toContain("IX_order_items_variant_id");
    expect(maintenance.indexOf("Referenced compatibility pair cannot be removed")).toBeLessThan(
      maintenance.indexOf("DELETE dbo.unit_compatibilities"),
    );
    expect(maintenance).toContain("INSERT dbo.authorization_audit");
    expect(maintenance.indexOf("INSERT dbo.authorization_audit")).toBeLessThan(
      maintenance.indexOf("COMMIT TRANSACTION"),
    );
    expect(maintenance).toContain("IF XACT_STATE()<>0 ROLLBACK TRANSACTION");
    expect(maintenance).not.toMatch(
      /GRANT |guarded\.WriteReceipt|guarded\.ClaimReceipt|CREATE PROCEDURE/i,
    );
  });
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Models the approved shared serializable boundary for deterministic offline schedules. SQL-engine evidence remains a deployment gate. */
function pairBoundaryModel() {
  let state = {
    units: new Map([
      [1, 0],
      [2, 3],
      [3, 0],
    ]),
    pairs: new Set<string>(),
    references: new Set<string>(),
    audits: 0,
  };
  let tail = Promise.resolve();
  async function transaction(
    work: (draft: typeof state) => string,
    hold: Promise<void> = Promise.resolve(),
    fail = false,
  ) {
    const previous = tail;
    let release!: () => void;
    tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    const draft = {
      units: new Map(state.units),
      pairs: new Set(state.pairs),
      references: new Set(state.references),
      audits: state.audits,
    };
    try {
      await hold;
      const result = work(draft);
      if (fail) throw new Error("Synthetic precommit failure");
      state = draft;
      return result;
    } finally {
      release();
    }
  }
  return {
    add(base: number, selling: number, hold?: Promise<void>, fail = false) {
      return transaction(
        (draft) => {
          const key = base + ":" + selling;
          if (
            base === selling ||
            !draft.units.has(base) ||
            !draft.units.has(selling) ||
            draft.pairs.has(key)
          )
            return "CONFLICT";
          draft.pairs.add(key);
          draft.audits++;
          return "APPLIED";
        },
        hold,
        fail,
      );
    },
    remove(base: number, selling: number, hold?: Promise<void>) {
      return transaction((draft) => {
        const key = base + ":" + selling;
        if (!draft.pairs.has(key) || draft.references.has(key)) return "CONFLICT";
        draft.pairs.delete(key);
        draft.audits++;
        return "APPLIED";
      }, hold);
    },
    unitWrite(id: number, operation: "precision" | "remove", hold?: Promise<void>) {
      return transaction((draft) => {
        if ([...draft.pairs].some((key) => key.split(":").map(Number).includes(id)))
          return "CONFLICT";
        if (operation === "remove") draft.units.delete(id);
        else draft.units.set(id, 1);
        return "APPLIED";
      }, hold);
    },
    reference(base: number, selling: number, hold?: Promise<void>) {
      return transaction((draft) => {
        const key = base + ":" + selling;
        if (!draft.pairs.has(key)) return "CONFLICT";
        draft.references.add(key);
        return "APPLIED";
      }, hold);
    },
    snapshot() {
      return { pairs: [...state.pairs], references: [...state.references], audits: state.audits };
    },
  };
}

describe("offline serializable compatibility maintenance schedules", () => {
  it("preserves directed pairs, rejects duplicate and invalid additions, and rolls back an audit failure", async () => {
    const model = pairBoundaryModel();
    await expect(model.add(1, 2)).resolves.toBe("APPLIED");
    await expect(model.add(1, 2)).resolves.toBe("CONFLICT");
    await expect(model.add(1, 1)).resolves.toBe("CONFLICT");
    await expect(model.add(1, 99)).resolves.toBe("CONFLICT");
    await expect(model.add(1, 3, Promise.resolve(), true)).rejects.toThrow(
      "Synthetic precommit failure",
    );
    expect(model.snapshot()).toEqual({ pairs: ["1:2"], references: [], audits: 1 });
  });
  for (const unit of [1, 2]) {
    for (const operation of ["precision", "remove"] as const) {
      it(`pair-first schedule blocks ${operation} of Unit ${unit}`, async () => {
        const model = pairBoundaryModel();
        let release!: () => void;
        const hold = new Promise<void>((resolve) => {
          release = resolve;
        });
        const pairWrite = model.add(1, 2, hold);
        const unitWrite = model.unitWrite(unit, operation);
        release();
        await expect(pairWrite).resolves.toBe("APPLIED");
        await expect(unitWrite).resolves.toBe("CONFLICT");
      });
      it(`Unit-first ${operation} of Unit ${unit} serializes later pair admission`, async () => {
        const model = pairBoundaryModel();
        let release!: () => void;
        const hold = new Promise<void>((resolve) => {
          release = resolve;
        });
        const unitWrite = model.unitWrite(unit, operation, hold);
        const pairWrite = model.add(1, 2);
        release();
        await expect(unitWrite).resolves.toBe("APPLIED");
        await expect(pairWrite).resolves.toBe(operation === "remove" ? "CONFLICT" : "APPLIED");
      });
    }
  }
  it("reference-first and removal-first schedules preserve the existing conversion protection contract", async () => {
    const referenced = pairBoundaryModel();
    await referenced.add(1, 2);
    const reference = referenced.reference(1, 2);
    const removal = referenced.remove(1, 2);
    await expect(reference).resolves.toBe("APPLIED");
    await expect(removal).resolves.toBe("CONFLICT");
    expect(referenced.snapshot()).toEqual({ pairs: ["1:2"], references: ["1:2"], audits: 1 });
    const unused = pairBoundaryModel();
    await unused.add(1, 2);
    const removeFirst = unused.remove(1, 2);
    const referenceAfter = unused.reference(1, 2);
    await expect(removeFirst).resolves.toBe("APPLIED");
    await expect(referenceAfter).resolves.toBe("CONFLICT");
    expect(unused.snapshot()).toEqual({ pairs: [], references: [], audits: 2 });
  });
});
