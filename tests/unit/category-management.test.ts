import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  categoryWriteActions,
  categoryWriteSchemas,
} from "@/application/validation/category-management";
import { AccountType } from "@/domain/entities/account";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import { categoryManagementWrite } from "@/server/catalog/category-http";
import { currentAuthorization } from "@/server/authorization/current";
import { getGuardedAdministration } from "@/server/composition/application-authentication";
import { categoryWritesEnabled } from "@/server/config/category-writes";
import { writeCategory } from "@/features/catalog/catalog-management-api";

vi.mock("@/server/config/category-writes", () => ({ categoryWritesEnabled: vi.fn() }));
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
const state = "a".repeat(64);
const binding = { accountId: 7, sessionReference: "synthetic-session" };
const executeCategory = vi.fn();
const administrativeBinding = vi.fn();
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
  return new NextRequest("http://localhost:3000/api/v1/staff/catalog/management/categories", {
    method,
    headers: { origin, host: "localhost:3000", "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(categoryWritesEnabled).mockReturnValue(true);
  authorize(
    "staff.enter",
    "catalog.management.read",
    "catalog.categories.create",
    "catalog.categories.update",
    "catalog.categories.move",
  );
  administrativeBinding.mockResolvedValue(binding);
  executeCategory.mockResolvedValue({ id: 9 });
  vi.mocked(getGuardedAdministration).mockResolvedValue({
    sessions: { administrativeBinding },
    guardedAdministration: { executeCategory },
  } as unknown as Awaited<ReturnType<typeof getGuardedAdministration>>);
});

describe("category guarded write contract", () => {
  it("normalizes labels, validates immutable codes and omits unavailable titles", () => {
    expect(
      categoryWriteSchemas.createCategory.parse({
        code: "test-root",
        label: "  TEST Root  ",
        parentId: null,
      }),
    ).toEqual({ code: "test-root", label: "test root", parentId: null });
    expect(
      categoryWriteSchemas.createCategory.safeParse({ code: "TEST", label: "test", parentId: null })
        .success,
    ).toBe(false);
    expect(
      categoryWriteSchemas.createCategory.safeParse({
        code: "test",
        label: "test",
        parentId: null,
        titleFa: null,
      }).success,
    ).toBe(false);
    expect(
      categoryWriteSchemas.editCategory.safeParse({ id: 9, label: "test", expectedRevision: 1 })
        .success,
    ).toBe(false);
    expect(
      categoryWriteSchemas.editCategory.parse({ id: 9, label: "تست", expectedState: state })
        .expectedState,
    ).toBe(state.toUpperCase());
  });
  it("binds all three method/path combinations to server-resolved actor and typed arguments", async () => {
    expect(
      (
        await categoryManagementWrite(
          request("POST", { code: "test", label: " TEST ", parentId: null }),
          "categories",
          [],
        )
      ).status,
    ).toBe(201);
    expect(executeCategory).toHaveBeenLastCalledWith(binding, "createCategory", {
      code: "test",
      label: "test",
      parentId: null,
    });
    expect(
      (
        await categoryManagementWrite(
          request("PATCH", { label: "new", expectedState: state }),
          "categories",
          ["9"],
        )
      ).status,
    ).toBe(200);
    expect(executeCategory).toHaveBeenLastCalledWith(binding, "editCategory", {
      id: 9,
      label: "new",
      expectedState: state.toUpperCase(),
    });
    expect(
      (
        await categoryManagementWrite(
          request("POST", { parentId: null, expectedParentId: 2, expectedState: state }),
          "categories",
          ["9", "move"],
        )
      ).status,
    ).toBe(200);
    expect(executeCategory).toHaveBeenLastCalledWith(binding, "moveCategory", {
      id: 9,
      parentId: null,
      expectedParentId: 2,
      expectedState: state.toUpperCase(),
    });
  });
  it("rejects disabled writes, wrong routes, cross-origin and missing independent permission", async () => {
    const body = { code: "test", label: "test", parentId: null };
    vi.mocked(categoryWritesEnabled).mockReturnValue(false);
    expect((await categoryManagementWrite(request("POST", body), "categories", [])).status).toBe(
      404,
    );
    vi.mocked(categoryWritesEnabled).mockReturnValue(true);
    expect((await categoryManagementWrite(request("POST", body), "products", [])).status).toBe(404);
    expect(
      (
        await categoryManagementWrite(
          request("POST", body, "http://different.test"),
          "categories",
          [],
        )
      ).status,
    ).toBe(403);
    authorize("staff.enter", "catalog.management.read", "catalog.categories.update");
    expect((await categoryManagementWrite(request("POST", body), "categories", [])).status).toBe(
      403,
    );
    expect(executeCategory).not.toHaveBeenCalled();
  });
  it("rejects supplied IDs, invalid tokens and premature title writes before guarded execution", async () => {
    expect(
      (
        await categoryManagementWrite(
          request("PATCH", { id: 10, label: "test", expectedState: state }),
          "categories",
          ["9"],
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await categoryManagementWrite(
          request("PATCH", { label: "test", expectedState: "invalid" }),
          "categories",
          ["9"],
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await categoryManagementWrite(
          request("POST", { code: "test", label: "test", parentId: null, titleEn: "test" }),
          "categories",
          [],
        )
      ).status,
    ).toBe(400);
    expect(executeCategory).not.toHaveBeenCalled();
  });
  it("sends stable IDs in the route and retains conflict feedback", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: false, code: "CONFLICT" }), { status: 409 }),
      );
    vi.stubGlobal("fetch", fetch);
    try {
      expect(
        await writeCategory("editCategory", { id: 9, label: "test", expectedState: state }),
      ).toEqual({ ok: false, code: "conflict", fields: { request: ["conflict"] } });
      expect(fetch).toHaveBeenCalledWith(
        "/api/v1/staff/catalog/management/categories/9",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ label: "test", expectedState: state }),
        }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("rolls back a rejected mutation before the separate verified rejection audit", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ utc: "2026-12-18T12:00:00.1234567" }])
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
      administration.executeCategory(binding, "editCategory", {
        id: 9,
        label: "test",
        expectedState: state,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(events).toEqual(["begin", "rollback", "begin", "commit"]);
    expect(query.mock.calls[1]).toContainEqual(
      expect.objectContaining({ sql: "guarded.EditCategoryMetadata" }),
    );
    expect(query.mock.calls[2][0].join(" ")).toContain("guarded.RecordVerifiedRejection");
    expect(query.mock.calls[2]).toContain(29);
    expect(query.mock.calls[2]).toContain("catalog.categories.update");
    expect(query.mock.calls[2][1]).toBe(query.mock.calls[1][1]);
  });
  it("reconciles an uncertain commit with the original bound envelope without resubmitting a mutation", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ utc: "2026-12-18T12:00:00.1234567" }])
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
      administration.executeCategory(binding, "createCategory", {
        code: "test",
        label: "test",
        parentId: null,
      }),
    ).resolves.toEqual({ id: 9 });
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
    expect(query.mock.calls[2][1]).toBe(query.mock.calls[1][1]);
    expect(query.mock.calls[2]).toContain(28);
  });
  it("pins the exact registry scope, procedure bindings, prior hashes and receipt extensions", () => {
    const directory = "docs/migrations/drafts/";
    const manifestBytes = readFileSync(directory + "CATEGORY-API-001.manifest.json");
    const manifest = JSON.parse(manifestBytes.toString("utf8"));
    const sql = readFileSync(directory + "CATEGORY-API-001.sql", "utf8");
    expect(sql).toContain(createHash("sha256").update(manifestBytes).digest("hex"));
    expect(manifest.operations.map((entry: { code: string }) => entry.code)).toEqual(
      Object.values(categoryWriteActions),
    );
    for (const [file, hash] of Object.entries(manifest.prerequisites))
      expect(
        createHash("sha256")
          .update(readFileSync(directory + file))
          .digest("hex"),
      ).toBe(hash);
    expect(sql.match(/CREATE PROCEDURE guarded\./g)).toHaveLength(3);
    expect(sql.match(/ALTER PROCEDURE guarded\./g)).toHaveLength(2);
    expect(sql.match(/GRANT EXECUTE ON OBJECT::guarded\./g)).toHaveLength(3);
    expect(sql).toContain("GetReparentedValue(@old_path,@new_path)");
    expect(sql).toContain("@changed<>@expected_rows");
    expect(sql).toContain("(11,12,26,27,28,29,30)");
    expect(sql).toContain("(11,12,27,28,29,30)");
    const definition = (text: string, name: string) => {
      const start = text.indexOf("ALTER PROCEDURE guarded." + name);
      return text.slice(start, text.indexOf("\nGO", start)).trim().replaceAll("\r", "");
    };
    const rejection = definition(
      readFileSync(directory + "0027_account_lifecycle_primary_batch_fix.sql", "utf8"),
      "RecordVerifiedRejection",
    );
    const receipt = definition(
      readFileSync(directory + "0028_own_password_change_primary.sql", "utf8"),
      "ReadOperationReceipt",
    );
    expect(definition(sql, "RecordVerifiedRejection")).toBe(
      rejection.replace(
        "(23,N'account.superAdminUpdate')) actions",
        "(23,N'account.superAdminUpdate'),(28,N'catalog.categories.create'),(29,N'catalog.categories.update'),(30,N'catalog.categories.move')) actions",
      ),
    );
    expect(definition(sql, "ReadOperationReceipt")).toBe(
      receipt.replace("(11,12,27)", "(11,12,27,28,29,30)"),
    );
    for (const prior of [rejection, receipt])
      expect(sql).toContain(
        createHash("sha256").update(prior, "utf16le").digest("hex").toUpperCase(),
      );

    expect(sql).not.toMatch(
      /\b(INSERT|UPDATE|DELETE)\s+(?:INTO\s+|FROM\s+)?dbo\.(?:products|product_variants|role_menus)\b/i,
    );

    expect(createHash("sha256").update(sql).digest("hex")).toBe(
      "16930544a3eb5dd6bf2385a02ecaa7748edcf1165acb18ea287944eee14092d9",
    );

    const storedRejection = rejection.replace("ALTER PROCEDURE", "CREATE PROCEDURE");
    const storedReceipt =
      "-- Preserve the existing reconciliation behavior and add only GWP-027.\n" +
      receipt.replace("ALTER PROCEDURE", "CREATE PROCEDURE");
    const successor = readFileSync(
      directory + "CATEGORY-API-001.primary-preflight-fix.sql",
      "utf8",
    );
    const definitionHash = (value: string) =>
      createHash("sha256").update(value, "utf16le").digest("hex").toUpperCase();
    expect(successor).toBe(
      sql
        .replace('"instance":"c23018\\MYSQL"', '"instance":"c23018\\\\MYSQL"')
        .replace(definitionHash(rejection), definitionHash(storedRejection))
        .replace(definitionHash(receipt), definitionHash(storedReceipt)),
    );
    expect(createHash("sha256").update(successor).digest("hex")).toBe(
      "98e898977c9d8e40974610a3ef415237511b4001a309dde09cfdc8fd586f090f",
    );
    const embeddedManifests = [
      ...successor.matchAll(/DECLARE @(?:manifest|payload) nvarchar\(max\)\s*=\s*N'([^']*)'/g),
    ];
    expect(embeddedManifests).toHaveLength(2);
    for (const [, embedded] of embeddedManifests) expect(JSON.parse(embedded)).toEqual(manifest);
  });
});
