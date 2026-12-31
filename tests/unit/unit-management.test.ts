import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import { AuthorizationError } from "@/application/services/authorization-service";
import { unitWriteActions, unitWriteSchemas } from "@/application/validation/unit-management";
import { guardedReceiptProcedureIdSchema } from "@/infrastructure/persistence/guarded-receipt-repository";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { currentAuthorization } from "@/server/authorization/current";
import { getGuardedAdministration } from "@/server/composition/application-authentication";
import { unitWritesEnabled } from "@/server/config/unit-writes";
import { unitManagementWrite } from "@/server/catalog/category-http";
import { writeUnit } from "@/features/catalog/catalog-management-api";

vi.mock("@/server/config/unit-writes", () => ({ unitWritesEnabled: vi.fn() }));
vi.mock("@/server/authorization/current", () => ({ currentAuthorization: vi.fn() }));
vi.mock("@/server/authorization/identity", () => ({ getCurrentIdentity: vi.fn() }));
vi.mock("@/server/authentication/http", () => ({
  validAuthenticationOrigin: (request: NextRequest) =>
    request.headers.get("origin") === "http://localhost:3000",
  readBoundedJson: (request: NextRequest) => request.json(),
}));
vi.mock("@/server/composition/application-authentication", () => ({
  getGuardedAdministration: vi.fn(),
}));

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const state = "a".repeat(64);
const binding = { accountId: 7, sessionReference: "synthetic-session" };
const executeUnit = vi.fn();
const administrativeBinding = vi.fn();
const create = { code: "Test-A", label: "  TEST Unit  ", maxDecimals: 2 };
const edit = { label: "test unit", maxDecimals: 3, expectedState: state };

function authorize(...actions: AuthorizationAction[]) {
  vi.mocked(currentAuthorization).mockResolvedValue({
    user: {
      id: 7,
      name: "synthetic",
      mobile: "",
      accountType: AccountType.STAFF,
      isSuperAdmin: false,
      isActive: true,
      roles: [],
    },
    grants: new Set(),
    actions: new Set(actions),
  });
}

function request(method: string, data: unknown, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/v1/staff/catalog/management/units", {
    method,
    headers: { origin, host: "localhost:3000", "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(unitWritesEnabled).mockReturnValue(true);
  authorize("staff.enter", "catalog.management.read", ...Object.values(unitWriteActions));
  administrativeBinding.mockResolvedValue(binding);
  executeUnit.mockResolvedValue({ id: 9 });
  vi.mocked(getGuardedAdministration).mockResolvedValue({
    sessions: { administrativeBinding },
    guardedAdministration: { executeUnit },
  } as unknown as Awaited<ReturnType<typeof getGuardedAdministration>>);
});

describe("guarded Unit write integration", () => {
  it("keeps the independent Unit capability disabled until explicitly enabled in primary legacy mode", async () => {
    const config = await vi.importActual<typeof import("@/server/config/unit-writes")>(
      "@/server/config/unit-writes",
    );
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
    vi.stubEnv("PRODUCT_FLOW_UNIT_WRITES_ENABLED", "0");
    vi.stubEnv("PRODUCT_FLOW_MULTILINGUAL_TITLES", "0");
    vi.stubEnv("CATALOG_MANAGEMENT_PREVIEW", "false");
    try {
      expect(config.unitWritesEnabled()).toBe(false);
      vi.stubEnv("PRODUCT_FLOW_UNIT_WRITES_ENABLED", "1");
      expect(config.unitWritesEnabled()).toBe(true);
      vi.stubEnv("CATALOG_MANAGEMENT_PREVIEW", "true");
      expect(config.unitWritesEnabled()).toBe(false);
      vi.stubEnv("CATALOG_MANAGEMENT_PREVIEW", "false");
      vi.stubEnv("PRODUCT_FLOW_MULTILINGUAL_TITLES", "1");
      expect(config.unitWritesEnabled()).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("preserves exact codes, normalizes labels and accepts only supported precision and state", () => {
    expect(unitWriteSchemas.createUnit.parse(create)).toEqual({
      code: "Test-A",
      label: "test unit",
      maxDecimals: 2,
    });
    for (const code of ["", " A", "A\t", "A".repeat(25), "😀".repeat(13)])
      expect(unitWriteSchemas.createUnit.safeParse({ ...create, code }).success).toBe(false);
    for (const maxDecimals of [-1, 4, 1.5, "2"])
      expect(unitWriteSchemas.createUnit.safeParse({ ...create, maxDecimals }).success).toBe(false);
    expect(unitWriteSchemas.createUnit.safeParse({ ...create, titleEn: "test" }).success).toBe(
      false,
    );
    expect(unitWriteSchemas.editUnit.safeParse({ id: 9, ...edit, code: "new" }).success).toBe(
      false,
    );
    expect(unitWriteSchemas.editUnit.parse({ id: 9, ...edit }).expectedState).toBe(
      state.toUpperCase(),
    );
    expect(unitWriteSchemas.removeUnit.safeParse({ id: 9, expectedRevision: 1 }).success).toBe(
      false,
    );
  });

  it("allows the three exact method and selection combinations and binds server identity", async () => {
    expect((await unitManagementWrite(request("POST", create), "units", [])).status).toBe(201);
    expect(executeUnit).toHaveBeenLastCalledWith(binding, "createUnit", {
      code: "Test-A",
      label: "test unit",
      maxDecimals: 2,
    });
    expect((await unitManagementWrite(request("PATCH", edit), "units", ["9"])).status).toBe(200);
    expect(executeUnit).toHaveBeenLastCalledWith(binding, "editUnit", {
      id: 9,
      ...edit,
      expectedState: state.toUpperCase(),
    });
    expect(
      (await unitManagementWrite(request("DELETE", { expectedState: state }), "units", ["9"]))
        .status,
    ).toBe(200);
    expect(executeUnit).toHaveBeenLastCalledWith(binding, "removeUnit", {
      id: 9,
      expectedState: state.toUpperCase(),
    });
  });

  it("rejects disabled targets, invalid routes, cross-origin requests and missing independent permission", async () => {
    vi.mocked(unitWritesEnabled).mockReturnValue(false);
    expect((await unitManagementWrite(request("POST", create), "units", [])).status).toBe(404);
    vi.mocked(unitWritesEnabled).mockReturnValue(true);
    expect((await unitManagementWrite(request("POST", create), "categories", [])).status).toBe(404);
    expect((await unitManagementWrite(request("POST", create), "units", ["9"])).status).toBe(404);
    expect(
      (await unitManagementWrite(request("DELETE", { expectedState: state }), "units", ["0"]))
        .status,
    ).toBe(400);
    expect(
      (await unitManagementWrite(request("POST", create, "https://example.invalid"), "units", []))
        .status,
    ).toBe(403);
    expect(
      (await unitManagementWrite(request("POST", { ...create, id: 9 }), "units", [])).status,
    ).toBe(400);
    authorize("staff.enter", "catalog.management.read", "catalog.units.create");
    expect((await unitManagementWrite(request("PATCH", edit), "units", ["9"])).status).toBe(403);
    expect(
      (await unitManagementWrite(request("DELETE", { expectedState: state }), "units", ["9"]))
        .status,
    ).toBe(403);
    authorize("staff.enter", "catalog.units.create");
    expect((await unitManagementWrite(request("POST", create), "units", [])).status).toBe(403);
    vi.mocked(currentAuthorization).mockRejectedValueOnce(
      new AuthorizationError("UNAUTHENTICATED"),
    );
    expect((await unitManagementWrite(request("POST", create), "units", [])).status).toBe(401);
    expect(executeUnit).not.toHaveBeenCalled();
  });

  it("uses the approved DELETE payload and retains actionable conflict feedback", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: false, code: "CONFLICT" }), { status: 409 }),
      );
    vi.stubGlobal("fetch", fetch);
    try {
      expect(await writeUnit("removeUnit", { id: 9, expectedState: state })).toMatchObject({
        ok: false,
        code: "conflict",
      });
      expect(fetch).toHaveBeenCalledWith(
        "/api/v1/staff/catalog/management/units/9",
        expect.objectContaining({
          method: "DELETE",
          body: JSON.stringify({ expectedState: state }),
        }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rolls back a rejected Unit mutation before recording the same bound rejection", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ utc: "2026-12-19T12:00:00.1234567" }])
      .mockResolvedValueOnce([{ contract_version: 1, outcome: 3, reason: "CONFLICT" }])
      .mockResolvedValueOnce([{ contract_version: 1, outcome: 1, reason: "OK", audit_id: 100 }]);
    const events: string[] = [];
    const writer = {
      $transaction: vi.fn(async (work, options) => {
        expect(options.isolationLevel).toBe("Serializable");
        events.push("begin");
        try {
          const result = await work({ $queryRaw: query });
          events.push("commit");
          return result;
        } catch (error) {
          events.push("rollback");
          throw error;
        }
      }),
    };
    const administration = new GuardedAdministration(
      {} as PrismaClient,
      writer,
      new Uint8Array(32).fill(1),
      1,
    );
    await expect(
      administration.executeUnit(binding, "removeUnit", { id: 9, expectedState: state }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(events).toEqual(["begin", "rollback", "begin", "commit"]);
    expect(query.mock.calls[1]).toContainEqual(
      expect.objectContaining({ sql: "guarded.RemoveUnusedUnit" }),
    );
    expect(query.mock.calls[2][0].join(" ")).toContain("guarded.RecordVerifiedRejection");
    expect(query.mock.calls[2]).toContain(33);
    expect(query.mock.calls[2][1]).toBe(query.mock.calls[1][1]);
  });

  it("routes each Unit command to its fixed guarded procedure and normalized arguments", async () => {
    const commands = [
      {
        operation: "createUnit",
        input: create,
        procedure: "guarded.CreateUnit",
        args: ["Test-A", "test unit", 2],
      },
      {
        operation: "editUnit",
        input: { id: 9, ...edit },
        procedure: "guarded.EditUnitMetadata",
        args: [9, state.toUpperCase(), "test unit", 3],
      },
      {
        operation: "removeUnit",
        input: { id: 9, expectedState: state },
        procedure: "guarded.RemoveUnusedUnit",
        args: [9, state.toUpperCase()],
      },
    ] as const;
    for (const command of commands) {
      const query = vi
        .fn()
        .mockResolvedValueOnce([{ utc: "2026-12-19T12:00:00.1234567" }])
        .mockResolvedValueOnce([{ contract_version: 1, outcome: 1, reason: "OK", resource_id: 9 }]);
      const writer = {
        $transaction: vi.fn(async (work, options) => {
          expect(options.isolationLevel).toBe("Serializable");
          return work({ $queryRaw: query });
        }),
      };
      const administration = new GuardedAdministration(
        {} as PrismaClient,
        writer,
        new Uint8Array(32).fill(1),
        1,
      );
      await expect(
        administration.executeUnit(binding, command.operation, command.input),
      ).resolves.toEqual({ id: 9 });
      expect(query).toHaveBeenCalledTimes(2);
      expect(query.mock.calls[1]).toContainEqual(
        expect.objectContaining({ sql: command.procedure }),
      );
      expect(query.mock.calls[1]).toContainEqual(
        expect.objectContaining({ values: [...command.args] }),
      );
    }
  });

  it("reconciles an uncertain Unit commit with the original receipt envelope", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ utc: "2026-12-19T12:00:00.1234567" }])
      .mockResolvedValueOnce([{ contract_version: 1, outcome: 1, reason: "OK", resource_id: 9 }])
      .mockResolvedValueOnce([
        {
          contract_version: 1,
          outcome: 1,
          reason: "OK",
          reconciled: true,
          resource_id: 9,
          resource_version: null,
        },
      ]);
    let opened = 0;
    const writer = {
      $transaction: vi.fn(async (work, options) => {
        expect(options.isolationLevel).toBe("Serializable");
        const result = await work({ $queryRaw: query });
        if (++opened === 1) throw new Error("Synthetic lost commit acknowledgement");
        return result;
      }),
    };
    const administration = new GuardedAdministration(
      {} as PrismaClient,
      writer,
      new Uint8Array(32).fill(1),
      1,
    );
    await expect(
      administration.executeUnit(binding, "editUnit", { id: 9, ...edit }),
    ).resolves.toEqual({ id: 9 });
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
    expect(query.mock.calls[2][1]).toBe(query.mock.calls[1][1]);
    expect(query.mock.calls[2]).toContain(32);
  });
});

const root = "docs/migrations/drafts/";
const sql = readFileSync(root + "UNIT-API-001.sql", "utf8");
const manifestBytes = readFileSync(root + "UNIT-API-001.manifest.json");
const manifest = JSON.parse(manifestBytes.toString("utf8")) as {
  operations: { code: string; procedureId: number; procedure: string }[];
  incomingForeignKeys: { parent_table: string; parent_column: string; range_index: string }[];
  receiptConstraint: { before: number[]; after: number[] };
  receiptRead: { before: number[]; after: number[] };
  postModuleHashes: Record<string, string>;
  prerequisites: Record<string, string>;
};
const definitions = [...sql.matchAll(/EXEC sys\.sp_executesql N'((?:[^']|'')*)';/g)].map((match) =>
  match[1].replaceAll("''", "'"),
);

/** Evaluates only the pinned IN/BETWEEN predicate shape, over the complete SMALLINT domain. */
function allowedByPredicate(predicate: string) {
  const numbers = [
    ...predicate.matchAll(/(?:procedure_id|@original_id) IN \(([\d, ]+)\)/g),
  ].flatMap((match) => match[1].split(",").map(Number));
  const ranges = [
    ...predicate.matchAll(/(?:procedure_id|@original_id) BETWEEN (\d+) AND (\d+)/g),
  ].map((match) => [Number(match[1]), Number(match[2])]);
  return Array.from({ length: 65536 }, (_, i) => i - 32768).filter(
    (value) =>
      numbers.includes(value) || ranges.some(([first, last]) => value >= first && value <= last),
  );
}

describe("Unit physical deployment contract", () => {
  it("pins the exact manifest, predecessor bytes, module hashes and complete procedure allowlists", () => {
    const embedded = sql
      .match(/DECLARE @manifest nvarchar\(max\)=N'((?:[^']|'')*)';/)![1]
      .replaceAll("''", "'");
    expect(JSON.parse(embedded)).toEqual(manifest);
    expect(sql).toContain(createHash("sha256").update(manifestBytes).digest("hex"));
    for (const [file, hash] of Object.entries(manifest.prerequisites))
      expect(
        createHash("sha256")
          .update(readFileSync(root + file))
          .digest("hex"),
      ).toBe(hash);
    for (const definition of definitions) {
      const name = definition.match(/PROCEDURE guarded\.(\w+)/)![1];
      expect(
        createHash("sha256")
          .update(definition.replace(/^ALTER PROCEDURE/, "CREATE PROCEDURE").trim(), "utf16le")
          .digest("hex")
          .toUpperCase(),
      ).toBe(manifest.postModuleHashes[name]);
    }
    expect(definitions).toHaveLength(5);
    expect(manifest.operations.map(({ code }) => code)).toEqual(Object.values(unitWriteActions));
    expect(manifest.receiptConstraint.after).toEqual([
      ...manifest.receiptConstraint.before,
      31,
      32,
      33,
    ]);
    expect(manifest.receiptRead.after).toEqual([...manifest.receiptRead.before, 31, 32, 33]);
    const constraint = sql.match(/CHECK \((procedure_id BETWEEN 1 AND 8[^\n]+)\);/)![1];
    expect(allowedByPredicate(constraint)).toEqual(manifest.receiptConstraint.after);
    const reader = definitions.find((definition) =>
      definition.startsWith("ALTER PROCEDURE guarded.ReadOperationReceipt"),
    )!;
    expect(allowedByPredicate(reader)).toEqual(manifest.receiptRead.after);
    const schemaIds = Array.from({ length: 65536 }, (_, i) => i - 32768).filter(
      (value) => guardedReceiptProcedureIdSchema.safeParse(value).success,
    );
    expect(schemaIds.filter((id) => id <= 33)).toEqual(manifest.receiptRead.after);
    expect(schemaIds.filter((id) => id > 33)).toEqual([
      34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54,
    ]);
    const rejection = definitions.find((definition) =>
      definition.startsWith("ALTER PROCEDURE guarded.RecordVerifiedRejection"),
    )!;
    for (const operation of manifest.operations)
      expect(rejection).toContain(`(${operation.procedureId},N'${operation.code}')`);
  }, 60000);

  it("checks every confirmed FK under its indexed serializable range before precision changes or removal", () => {
    expect(manifest.incomingForeignKeys).toHaveLength(4);
    for (const name of ["EditUnitMetadata", "RemoveUnusedUnit"]) {
      const definition = definitions.find((definition) =>
        definition.startsWith(`CREATE PROCEDURE guarded.${name}`),
      )!;
      const parent = definition.indexOf("WITH (XLOCK,HOLDLOCK,INDEX(PK_units))");
      expect(parent).toBeGreaterThan(definition.indexOf("EXEC guarded.LockBoundary 1"));
      for (const fk of manifest.incomingForeignKeys) {
        const check = definition.indexOf(
          `FROM dbo.${fk.parent_table} WITH (UPDLOCK,HOLDLOCK,INDEX(${fk.range_index})) WHERE ${fk.parent_column}=@unit`,
        );
        expect(check).toBeGreaterThan(parent);
        expect(check).toBeLessThan(
          definition.indexOf(name === "EditUnitMetadata" ? "UPDATE dbo.units" : "DELETE dbo.units"),
        );
      }
      if (name === "EditUnitMetadata") {
        expect(definition).toMatch(/IF @before_precision<>@precision\s+BEGIN\s+IF EXISTS/);
      }
    }
  });
});

/** Models the exclusive parent-key/range boundary with deterministically scheduled, synthetic transactions. */
function unitLockModel() {
  let tail = Promise.resolve();
  let present = true;
  let precision = 2;
  const references = new Set<string>();
  async function transaction<T>(work: () => Promise<T>) {
    const previous = tail;
    let release!: () => void;
    tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }
  return {
    reference(kind: string, beforeCommit: Promise<void>) {
      return transaction(async () => {
        if (!present) return "FK_REJECTED";
        await beforeCommit;
        references.add(kind);
        return `CREATED_AT_${precision}`;
      });
    },
    change(operation: "precision" | "remove" | "label", beforeCommit: Promise<void>) {
      return transaction(async () => {
        if (!present) return "NOT_FOUND";
        if (operation !== "label" && references.size) return "CONFLICT";
        await beforeCommit;
        if (operation === "remove") present = false;
        if (operation === "precision") precision = 3;
        return "APPLIED";
      });
    },
  };
}

describe("offline concurrent reference schedules", () => {
  for (const { parent_table: reference } of manifest.incomingForeignKeys) {
    for (const operation of ["precision", "remove"] as const) {
      it(`${reference}: rejects ${operation} when the reference commits first`, async () => {
        const unit = unitLockModel();
        let release!: () => void;
        const referenceCommit = new Promise<void>((resolve) => {
          release = resolve;
        });
        const referenceWrite = unit.reference(reference, referenceCommit);
        let completed = false;
        const unitWrite = unit.change(operation, Promise.resolve()).then((result) => {
          completed = true;
          return result;
        });
        await Promise.resolve();
        expect(completed).toBe(false);
        release();
        await expect(referenceWrite).resolves.toBe("CREATED_AT_2");
        await expect(unitWrite).resolves.toBe("CONFLICT");
        await expect(unit.change("label", Promise.resolve())).resolves.toBe("APPLIED");
      });

      it(`${reference}: serializes reference creation after ${operation} commits first`, async () => {
        const unit = unitLockModel();
        let release!: () => void;
        const unitCommit = new Promise<void>((resolve) => {
          release = resolve;
        });
        const unitWrite = unit.change(operation, unitCommit);
        let completed = false;
        const referenceWrite = unit.reference(reference, Promise.resolve()).then((result) => {
          completed = true;
          return result;
        });
        await Promise.resolve();
        expect(completed).toBe(false);
        release();
        await expect(unitWrite).resolves.toBe("APPLIED");
        await expect(referenceWrite).resolves.toBe(
          operation === "remove" ? "FK_REJECTED" : "CREATED_AT_3",
        );
      });
    }
  }
});
