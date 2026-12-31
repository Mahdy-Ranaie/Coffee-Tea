import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PrismaClient, Prisma } from "@prisma/client";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import {
  productRequestBytes,
  variantRequestBytes,
  productVariantWriteActions,
  productVariantWriteSchemas,
  canonicalVariantConversions,
} from "@/application/validation/product-variant-management";
import { SqlServerCatalogManagementReader } from "@/infrastructure/persistence/repositories/sql-server/catalog-management-reader";
import { guardedReceiptProcedureIdSchema } from "@/infrastructure/persistence/guarded-receipt-repository";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { currentAuthorization } from "@/server/authorization/current";
import { getGuardedAdministration } from "@/server/composition/application-authentication";
import { productVariantManagementWrite } from "@/server/catalog/category-http";
import {
  productWritesEnabled,
  variantMetadataWritesEnabled,
  variantConversionWritesEnabled,
  productLifecycleWritesEnabled,
  variantLifecycleWritesEnabled,
} from "@/server/config/product-variant-writes";
import { writeProductVariant } from "@/features/catalog/catalog-management-api";

vi.mock("@/server/config/product-variant-writes", () => ({
  productWritesEnabled: vi.fn(),
  variantMetadataWritesEnabled: vi.fn(),
  variantConversionWritesEnabled: vi.fn(),
  productLifecycleWritesEnabled: vi.fn(),
  variantLifecycleWritesEnabled: vi.fn(),
}));
vi.mock("@/server/authorization/current", () => ({ currentAuthorization: vi.fn() }));
vi.mock("@/server/authorization/identity", () => ({ getCurrentIdentity: vi.fn() }));
vi.mock("@/server/authentication/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/authentication/http")>();
  return {
    ...actual,
    validAuthenticationOrigin: (request: NextRequest) =>
      request.headers.get("origin") === "http://localhost:3000",
  };
});
vi.mock("@/server/composition/application-authentication", () => ({
  getGuardedAdministration: vi.fn(),
}));

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const state = "a".repeat(64);
const binding = { accountId: 7, sessionReference: "synthetic-session" };
const create = { categoryId: 2, name: "  TEST Product  ", description: " Line One\nLine Two " };
const edit = { id: 9, categoryId: 2, name: "New name", expectedState: state };
const executeProductVariant = vi.fn();
const administrativeBinding = vi.fn();
function authorize(includeWrites = true, granted = Object.values(productVariantWriteActions)) {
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
    actions: new Set([
      "staff.enter",
      "catalog.management.read",
      ...(includeWrites ? granted : []),
    ] as const),
  });
}
function request(method: string, data: unknown, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/v1/staff/catalog/management", {
    method,
    headers: { origin, host: "localhost:3000", "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  authorize();
  vi.mocked(productWritesEnabled).mockReturnValue(true);
  vi.mocked(variantMetadataWritesEnabled).mockReturnValue(true);
  vi.mocked(variantConversionWritesEnabled).mockReturnValue(false);
  vi.mocked(productLifecycleWritesEnabled).mockReturnValue(false);
  vi.mocked(variantLifecycleWritesEnabled).mockReturnValue(false);
  administrativeBinding.mockResolvedValue(binding);
  executeProductVariant.mockResolvedValue({ id: 9 });
  vi.mocked(getGuardedAdministration).mockResolvedValue({
    sessions: { administrativeBinding },
    guardedAdministration: { executeProductVariant },
  } as unknown as Awaited<ReturnType<typeof getGuardedAdministration>>);
});

describe("approved Product and Variant metadata boundary", () => {
  it("normalizes names and multiline descriptions and preserves omission", () => {
    expect(productVariantWriteSchemas.createProduct.parse(create)).toEqual({
      categoryId: 2,
      name: "test product",
      description: "line one\nline two",
    });
    expect(productVariantWriteSchemas.editProduct.parse(edit)).not.toHaveProperty("description");
    expect(
      productVariantWriteSchemas.editProduct.parse({ ...edit, description: "" }).description,
    ).toBe("");
    expect(
      productVariantWriteSchemas.createProduct.safeParse({
        ...create,
        description: "a".repeat(16000),
      }).success,
    ).toBe(true);
    expect(
      productVariantWriteSchemas.createProduct.safeParse({
        ...create,
        description: "a".repeat(16001),
      }).success,
    ).toBe(false);
    expect(
      productVariantWriteSchemas.createProduct.safeParse({ ...create, published: true }).success,
    ).toBe(false);
    expect(
      productVariantWriteSchemas.editProduct.safeParse({ ...edit, active: true }).success,
    ).toBe(false);
  });
  it("preserves exact barcode semantics and rejects immutable and dependent fields", () => {
    const row = { id: 9, name: " Name ", expectedState: state };
    expect(productVariantWriteSchemas.editVariant.parse(row)).not.toHaveProperty("barcode");
    for (const barcode of ["", null])
      expect(productVariantWriteSchemas.editVariant.parse({ ...row, barcode }).barcode).toBeNull();
    expect(productVariantWriteSchemas.editVariant.parse({ ...row, barcode: "00A-b" }).barcode).toBe(
      "00A-b",
    );
    for (const barcode of [" A", "A\t", "a".repeat(101)])
      expect(productVariantWriteSchemas.editVariant.safeParse({ ...row, barcode }).success).toBe(
        false,
      );
    for (const field of ["sku", "productId", "baseUnitId", "sellingUnits", "active", "titleEn"])
      expect(
        productVariantWriteSchemas.editVariant.safeParse({ ...row, [field]: "changed" }).success,
      ).toBe(false);
  });
  it("routes the four independently authorized mutations", async () => {
    expect(
      (await productVariantManagementWrite(request("POST", create), "products", [])).status,
    ).toBe(201);
    expect(executeProductVariant).toHaveBeenLastCalledWith(
      binding,
      "createProduct",
      productVariantWriteSchemas.createProduct.parse(create),
    );
    const { id, ...body } = edit;
    expect(
      (await productVariantManagementWrite(request("PATCH", body), "products", [String(id)]))
        .status,
    ).toBe(200);
    expect(executeProductVariant).toHaveBeenLastCalledWith(
      binding,
      "editProduct",
      productVariantWriteSchemas.editProduct.parse(edit),
    );
    expect(
      (
        await productVariantManagementWrite(
          request("POST", { expectedState: state, published: false }),
          "products",
          ["9", "publication"],
        )
      ).status,
    ).toBe(200);
    expect(executeProductVariant).toHaveBeenLastCalledWith(binding, "setProductPublished", {
      id: 9,
      expectedState: state.toUpperCase(),
      published: false,
    });
    expect(
      (
        await productVariantManagementWrite(
          request("PATCH", { expectedState: state, name: "x", barcode: "" }),
          "variants",
          ["9"],
        )
      ).status,
    ).toBe(200);
    expect(executeProductVariant).toHaveBeenLastCalledWith(binding, "editVariant", {
      id: 9,
      expectedState: state.toUpperCase(),
      name: "x",
      barcode: null,
    });
  });
  it("rejects gated dependent operations, invalid origin, and absent independent authority", async () => {
    for (const [view, method, selection] of [
      ["variants", "POST", []],
      ["variants", "PATCH", ["9", "units"]],
      ["variants", "POST", ["9", "archive"]],
      ["variants", "POST", ["9", "restore"]],
      ["products", "POST", ["9", "archive"]],
      ["products", "POST", ["9", "restore"]],
    ] as const)
      expect(
        (await productVariantManagementWrite(request(method, {}), view, [...selection])).status,
      ).toBe(404);
    expect(
      (
        await productVariantManagementWrite(
          request("POST", create, "http://elsewhere.test"),
          "products",
          [],
        )
      ).status,
    ).toBe(403);
    authorize(false);
    expect(
      (await productVariantManagementWrite(request("POST", create), "products", [])).status,
    ).toBe(403);
    expect(executeProductVariant).not.toHaveBeenCalled();
  });
  it("enforces the actual byte-size limits before validation and guarded execution", async () => {
    const { readBoundedJson } = await vi.importActual<
      typeof import("@/server/authentication/http")
    >("@/server/authentication/http");
    for (const limit of [productRequestBytes, variantRequestBytes]) {
      const prefix = '{"text":"';
      const suffix = '"}';
      const text = prefix + "x".repeat(limit - prefix.length - suffix.length) + suffix;
      expect(
        await readBoundedJson(
          new Request("http://local", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: text,
          }),
          limit,
        ),
      ).toBeDefined();
      expect(
        await readBoundedJson(
          new Request("http://local", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: text.replace("x", "\u00e9"),
          }),
          limit,
        ),
      ).toBeUndefined();
    }
    expect(
      (
        await productVariantManagementWrite(
          request("POST", { ...create, description: "x".repeat(productRequestBytes) }),
          "products",
          [],
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await productVariantManagementWrite(
          request("PATCH", { name: "x".repeat(variantRequestBytes), expectedState: state }),
          "variants",
          ["9"],
        )
      ).status,
    ).toBe(400);
    expect(executeProductVariant).not.toHaveBeenCalled();
  });
  it("defaults both capabilities off and stages Variant after Product", async () => {
    const config = await vi.importActual<typeof import("@/server/config/product-variant-writes")>(
      "@/server/config/product-variant-writes",
    );
    try {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
      vi.stubEnv("PRODUCT_FLOW_MULTILINGUAL_TITLES", "0");
      vi.stubEnv("CATALOG_MANAGEMENT_PREVIEW", "false");
      vi.stubEnv("PRODUCT_FLOW_PRODUCT_WRITES_ENABLED", "0");
      vi.stubEnv("PRODUCT_FLOW_VARIANT_METADATA_WRITES_ENABLED", "1");
      vi.stubEnv("PRODUCT_FLOW_VARIANT_CONVERSION_WRITES_ENABLED", "1");
      expect(config.variantConversionWritesEnabled()).toBe(false);
      expect(config.productWritesEnabled()).toBe(false);
      expect(config.variantMetadataWritesEnabled()).toBe(false);
      vi.stubEnv("PRODUCT_FLOW_PRODUCT_WRITES_ENABLED", "1");
      expect(config.variantMetadataWritesEnabled()).toBe(true);
      expect(config.variantConversionWritesEnabled()).toBe(true);
      vi.stubEnv("PRODUCT_FLOW_VARIANT_CONVERSION_WRITES_ENABLED", "0");
      expect(config.variantConversionWritesEnabled()).toBe(false);
      vi.stubEnv("CATALOG_MANAGEMENT_PREVIEW", "true");
      expect(config.variantMetadataWritesEnabled()).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("binds fixed procedure IDs and optional-field sentinels through the guarded transaction", async () => {
    const commands = [
      ["createProduct", create, "guarded.CreateProduct", [2, "test product", "line one\nline two"]],
      [
        "editProduct",
        edit,
        "guarded.EditProductMetadata",
        [9, state.toUpperCase(), 2, "new name", null],
      ],
      [
        "editProduct",
        { ...edit, description: "" },
        "guarded.EditProductMetadata",
        [9, state.toUpperCase(), 2, "new name", ""],
      ],
      [
        "setProductPublished",
        { id: 9, expectedState: state, published: true },
        "guarded.SetProductPublication",
        [9, state.toUpperCase(), true],
      ],
      [
        "editVariant",
        { id: 9, expectedState: state, name: "x" },
        "guarded.EditVariantMetadata",
        [9, state.toUpperCase(), "x", false, null],
      ],
      [
        "editVariant",
        { id: 9, expectedState: state, name: "x", barcode: null },
        "guarded.EditVariantMetadata",
        [9, state.toUpperCase(), "x", true, null],
      ],
    ] as const;
    for (const [operation, input, procedure, args] of commands) {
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
      const admin = new GuardedAdministration(
        {} as PrismaClient,
        writer,
        new Uint8Array(32).fill(1),
        1,
      );
      await expect(admin.executeProductVariant(binding, operation, input)).resolves.toEqual({
        id: 9,
      });
      expect(query).toHaveBeenCalledTimes(2);
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ sql: procedure }));
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ values: [...args] }));
    }
  });

  it("validates exact Variant identity, bounds, unique conversion set and implicit base", () => {
    const valid = {
      productId: 2,
      sku: "00A-Case",
      name: "  TEST  ",
      barcode: "00Ab",
      baseUnitId: 1,
      sellingUnits: [
        { unitId: 2, baseFactor: 1000 },
        { unitId: 1, baseFactor: 1 },
      ],
    };
    const parsed = productVariantWriteSchemas.createVariant.parse(valid);
    expect(parsed).toMatchObject({ sku: "00A-Case", name: "test", barcode: "00Ab" });
    expect(canonicalVariantConversions(parsed.sellingUnits)).toBe(
      '[{"unitId":1,"baseFactor":1},{"unitId":2,"baseFactor":1000}]',
    );
    for (const bad of [
      { productId: 0 },
      { sku: " abc" },
      { sku: "x".repeat(101) },
      { barcode: " 000A" },
      { baseUnitId: 0 },
      { sellingUnits: [] },
      { sellingUnits: [{ unitId: 1, baseFactor: 2 }] },
      {
        sellingUnits: [
          { unitId: 1, baseFactor: 1 },
          { unitId: 1, baseFactor: 2 },
        ],
      },
      {
        sellingUnits: [
          { unitId: 1, baseFactor: 1 },
          { unitId: 2, baseFactor: 0 },
        ],
      },
      {
        sellingUnits: [
          { unitId: 1, baseFactor: 1 },
          { unitId: 2, baseFactor: 2147483648 },
        ],
      },
      {
        sellingUnits: [
          { unitId: 1, baseFactor: 1 },
          { unitId: 2, baseFactor: 1.5 },
        ],
      },
      { sellingUnits: Array.from({ length: 101 }, (_, i) => ({ unitId: i + 1, baseFactor: 1 })) },
      { id: 5 },
      { active: false },
    ])
      expect(productVariantWriteSchemas.createVariant.safeParse({ ...valid, ...bad }).success).toBe(
        false,
      );
    const edit = { id: 9, expectedState: state, baseUnitId: 1, sellingUnits: valid.sellingUnits };
    expect(productVariantWriteSchemas.editVariantUnits.safeParse(edit).success).toBe(true);
    for (const field of ["sku", "productId", "active", "name", "barcode"])
      expect(
        productVariantWriteSchemas.editVariantUnits.safeParse({ ...edit, [field]: "x" }).success,
      ).toBe(false);
  });
  it("opens only the newly approved exact routes with their independent authorization", async () => {
    vi.mocked(variantConversionWritesEnabled).mockReturnValue(true);
    const desired = {
      baseUnitId: 1,
      sellingUnits: [
        { unitId: 1, baseFactor: 1 },
        { unitId: 2, baseFactor: 1000 },
      ],
    };
    const create = { ...desired, productId: 2, name: " New ", sku: "001a", barcode: "00A" };
    const edit = { ...desired, expectedState: state };
    expect(
      (await productVariantManagementWrite(request("POST", create), "variants", [])).status,
    ).toBe(201);
    expect(executeProductVariant).toHaveBeenLastCalledWith(binding, "createVariant", {
      ...create,
      name: "new",
    });
    expect(
      (await productVariantManagementWrite(request("PATCH", edit), "variants", ["9", "units"]))
        .status,
    ).toBe(200);
    expect(executeProductVariant).toHaveBeenLastCalledWith(binding, "editVariantUnits", {
      ...edit,
      id: 9,
      expectedState: state.toUpperCase(),
    });
    expect(
      (
        await productVariantManagementWrite(
          request("PATCH", { ...edit, sku: "illegal" }),
          "variants",
          ["9", "units"],
        )
      ).status,
    ).toBe(400);
    expect(
      (await productVariantManagementWrite(request("POST", create), "variants", ["9", "archive"]))
        .status,
    ).toBe(404);
    authorize(true, ["catalog.variants.create"]);
    expect(
      (await productVariantManagementWrite(request("POST", create), "variants", [])).status,
    ).toBe(201);
    expect(
      (await productVariantManagementWrite(request("PATCH", edit), "variants", ["9", "units"]))
        .status,
    ).toBe(403);
    authorize(true, ["catalog.variants.units.update"]);
    expect(
      (await productVariantManagementWrite(request("POST", create), "variants", [])).status,
    ).toBe(403);
    expect(
      (await productVariantManagementWrite(request("PATCH", edit), "variants", ["9", "units"]))
        .status,
    ).toBe(200);
    authorize(false);
    expect(
      (await productVariantManagementWrite(request("POST", create), "variants", [])).status,
    ).toBe(403);
    expect(
      (await productVariantManagementWrite(request("PATCH", edit), "variants", ["9", "units"]))
        .status,
    ).toBe(403);
  });
  it("uses canonical conversion bindings and original receipt reconciliation after uncertain commits", async () => {
    const desired = {
      baseUnitId: 1,
      sellingUnits: [
        { unitId: 2, baseFactor: 1000 },
        { unitId: 1, baseFactor: 1 },
      ],
    };
    const json = canonicalVariantConversions(desired.sellingUnits);
    for (const [operation, body, procedure, args] of [
      [
        "createVariant",
        { ...desired, productId: 2, name: " New ", sku: "01x" },
        "guarded.CreateVariant",
        [2, "01x", "new", null, 1, json],
      ],
      [
        "editVariantUnits",
        { ...desired, id: 9, expectedState: state },
        "guarded.EditVariantUnits",
        [9, state.toUpperCase(), 1, json],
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
          if (++calls === 1) throw Error("Synthetic lost commit acknowledgment");
          return result;
        }),
      };
      const admin = new GuardedAdministration(
        {} as PrismaClient,
        writer,
        new Uint8Array(32).fill(1),
        1,
      );
      await expect(admin.executeProductVariant(binding, operation, body)).resolves.toEqual({
        id: 9,
      });
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ sql: procedure }));
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ values: [...args] }));
      expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
      expect(writer.$transaction).toHaveBeenCalledTimes(2);
    }
  });
  it("rolls back a rejected conversion command and records its guarded rejection without retrying mutation", async () => {
    const states: string[] = [];
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ utc: "2026-12-20T12:00:00.1234567" }])
      .mockResolvedValueOnce([{ contract_version: 1, outcome: 3, reason: "CONFLICT" }])
      .mockResolvedValueOnce([{ contract_version: 1, outcome: 1, reason: "OK", audit_id: 99 }]);
    const writer = {
      $transaction: vi.fn(async (work, options) => {
        expect(options.isolationLevel).toBe("Serializable");
        states.push("begin");
        try {
          const result = await work({ $queryRaw: query });
          states.push("commit");
          return result;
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
      admin.executeProductVariant(binding, "editVariantUnits", {
        id: 9,
        expectedState: state,
        baseUnitId: 1,
        sellingUnits: [{ unitId: 1, baseFactor: 1 }],
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(states).toEqual(["begin", "rollback", "begin", "commit"]);
    expect(query.mock.calls[2][0].join(" ")).toContain("guarded.RecordVerifiedRejection");
    expect(query.mock.calls[2]).toContain(39);
    expect(query.mock.calls[2]).toContain("catalog.variants.units.update");
  });
  it("sends separate create and complete desired-set conversion requests without embedded identity", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true, data: { id: 9 } }));
    vi.stubGlobal("fetch", fetch);
    try {
      const fields = { baseUnitId: 1, sellingUnits: [{ unitId: 1, baseFactor: 1 }] };
      await writeProductVariant("createVariant", {
        ...fields,
        productId: 2,
        sku: "A",
        name: "test",
      });
      await writeProductVariant("editVariantUnits", { ...fields, id: 9, expectedState: state });
      expect(fetch.mock.calls[0][0]).toMatch(/variants$/);
      expect(fetch.mock.calls[0][1].method).toBe("POST");
      expect(fetch.mock.calls[1][0]).toMatch(/variants\/9\/units$/);
      expect(fetch.mock.calls[1][1].method).toBe("PATCH");
      expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ ...fields, expectedState: state });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("sends publication and metadata to their exact routes without client-provided IDs", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true, data: { id: 9 } }));
    vi.stubGlobal("fetch", fetch);
    try {
      await writeProductVariant("setProductPublished", {
        id: 9,
        expectedState: state,
        published: false,
      });
      expect(fetch.mock.calls[0][0]).toContain("/products/9/publication");
      expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
        expectedState: state,
        published: false,
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

const root = "docs/migrations/drafts/";
const digest = (file: string) =>
  createHash("sha256")
    .update(readFileSync(root + file))
    .digest("hex");
type Manifest = {
  operations: { code: string; procedureId: number; procedure: string }[];
  receiptConstraint: { before: number[]; after: number[] };
  receiptRead: { before: number[]; after: number[] };
  predecessor: { artifact: string; sqlSha256: string; manifestSha256: string };
  priorModuleHashes: Record<string, string>;
  postModuleHashes: Record<string, string>;
};
function allowed(predicate: string) {
  const numbers = [
    ...predicate.matchAll(/(?:procedure_id|@original_id) IN\s*\(([\d, ]+)\)/g),
  ].flatMap((match) => match[1].split(",").map(Number));
  const ranges = [
    ...predicate.matchAll(/(?:procedure_id|@original_id) BETWEEN (\d+) AND (\d+)/g),
  ].map((match) => [Number(match[1]), Number(match[2])]);
  return Array.from({ length: 65536 }, (_, i) => i - 32768).filter(
    (value) => numbers.includes(value) || ranges.some(([a, b]) => value >= a && value <= b),
  );
}
function load(stage: string) {
  const name = stage === "VARIANT-CONVERSION" ? "VARIANT-CONVERSION-001" : stage + "-API-001";
  const sql = readFileSync(root + name + ".sql", "utf8");
  const manifest = JSON.parse(readFileSync(root + name + ".manifest.json", "utf8")) as Manifest;
  const verification = readFileSync(root + name + ".owner-verify.sql", "utf8");
  const definitions = [...sql.matchAll(/EXEC sys\.sp_executesql N'((?:[^']|'')*)';/g)].map((m) =>
    m[1].replaceAll("''", "'"),
  );
  return { name, sql, manifest, verification, definitions };
}
describe("sequential physical deployment contracts", () => {
  for (const stage of ["PRODUCT", "VARIANT", "VARIANT-CONVERSION"])
    it(
      "pins " + stage + " artifacts, grants, modules, predecessor and full SMALLINT domain",
      () => {
        const { name, sql, manifest, verification, definitions } = load(stage);
        for (const script of [sql, verification]) {
          const embedded = [
            ...script.matchAll(/DECLARE @manifest nvarchar\(max\)=N'((?:[^']|'')*)';/g),
          ];
          expect(embedded).toHaveLength(1);
          expect(JSON.parse(embedded[0][1].replaceAll("''", "'"))).toEqual(manifest);
          expect(script).toContain(digest(name + ".manifest.json"));
        }
        expect(digest(manifest.predecessor.artifact)).toBe(manifest.predecessor.sqlSha256);
        expect(digest(manifest.predecessor.artifact.replace(".sql", ".manifest.json"))).toBe(
          manifest.predecessor.manifestSha256,
        );
        expect(definitions).toHaveLength(manifest.operations.length + 2);
        for (const definition of definitions) {
          const moduleName = definition.match(/PROCEDURE guarded\.(\w+)/)![1];
          expect(
            createHash("sha256")
              .update(definition.replace(/^ALTER PROCEDURE/, "CREATE PROCEDURE").trim(), "utf16le")
              .digest("hex")
              .toUpperCase(),
          ).toBe(manifest.postModuleHashes[moduleName]);
        }
        expect(allowed(sql.match(/CHECK \((procedure_id BETWEEN 1 AND 8[^\n]+)\);/)![1])).toEqual(
          manifest.receiptConstraint.after,
        );
        expect(
          allowed(
            definitions.find((d) => d.startsWith("ALTER PROCEDURE guarded.ReadOperationReceipt"))!,
          ),
        ).toEqual(manifest.receiptRead.after);
        expect(manifest.receiptConstraint.after).toEqual([
          ...manifest.receiptConstraint.before,
          ...manifest.operations.map((o) => o.procedureId),
        ]);
        for (const op of manifest.operations) {
          expect(
            definitions.find((d) =>
              d.startsWith("ALTER PROCEDURE guarded.RecordVerifiedRejection"),
            ),
          ).toContain("(" + op.procedureId + ",N'" + op.code + "')");
          expect(sql).toContain(
            "GRANT EXECUTE ON OBJECT::" + op.procedure + " TO [ProductFlow_GuardedExecutor]",
          );
          const definition = definitions.find((d) =>
            d.startsWith("CREATE PROCEDURE " + op.procedure),
          )!;
          expect(definition).toContain("guarded.LockBoundary 1");
          expect(definition).toContain("guarded.ClaimReceipt " + op.procedureId);
          expect(definition).toContain("guarded.WriteReceipt " + op.procedureId);
          expect(definition).toContain("N'" + op.code + "'");
        }
        expect(sql).not.toMatch(
          /CREATE TABLE|CREATE DATABASE|ALTER TABLE dbo\.(products|product_variants|variant_units|units)/i,
        );
        expect(sql).toContain("IF XACT_STATE()<>0 ROLLBACK TRANSACTION");
      },
    );

  it("pins complete conversion reference guards, directed compatibility, precision and retained row identities", () => {
    const { manifest, definitions, sql } = load("VARIANT-CONVERSION");
    const compat = JSON.parse(readFileSync(root + "UNIT-COMPAT-001.manifest.json", "utf8"));
    expect(manifest.priorModuleHashes).toEqual(compat.postModuleHashes);
    expect(manifest.receiptConstraint.before).toEqual(compat.receiptConstraint);
    const create = definitions.find((d) => d.startsWith("CREATE PROCEDURE guarded.CreateVariant"))!;
    const edit = definitions.find((d) =>
      d.startsWith("CREATE PROCEDURE guarded.EditVariantUnits"),
    )!;
    for (const d of [create, edit]) {
      expect(d).toContain("EXEC guarded.LockBoundary 1");
      expect(d).toContain("XLOCK,HOLDLOCK,INDEX(PK_units)");
      expect(d).toContain("INDEX(PK_unit_compatibilities)");
      expect(d).toContain("d.base_factor % POWER");
      expect(d).toContain("COUNT(*) FROM OPENJSON(@selling)) NOT BETWEEN 1 AND 100");
      expect(d).toContain("GROUP BY unit_id HAVING COUNT(*)<>1");
      expect(d).toContain("INSERT dbo.authorization_audit");
      expect(d).toContain("EXEC guarded.WriteReceipt");
    }
    expect(create).toContain("INDEX(UQ_product_variants_sku)");
    expect(create).toContain("IF @active=0");
    expect(create).toContain("INSERT dbo.variant_units");
    for (const index of [
      "IX_product_prices_variant_id",
      "IX_order_items_variant_id",
      "IX_inventory_batches_variant_id_received_at_id",
      "IX_inventory_movements_variant_id",
      "IX_seller_allocations_batch_id",
      "IX_inventory_movements_batch_id",
    ])
      expect(edit).toContain("UPDLOCK,HOLDLOCK,INDEX(" + index + ")");
    expect(edit).toContain("Legacy incompatible or imprecise mappings");
    expect(edit).toContain("c.id");
    expect(edit).toContain("vu.id<>c.id");
    expect(edit).toContain("XLOCK,HOLDLOCK,INDEX(PK_product_variants)");
    expect(edit.indexOf("Historical rows")).toBeLessThan(
      edit.indexOf("UPDATE dbo.product_variants"),
    );
    expect(edit).not.toMatch(/SET\s+(?:sku|product_id|active)=/i);
    expect(sql.match(/^\s*GRANT[^;]+;/gm)?.map((s) => s.trim())).toEqual([
      "GRANT EXECUTE ON OBJECT::guarded.CreateVariant TO [ProductFlow_GuardedExecutor];",
      "GRANT EXECUTE ON OBJECT::guarded.EditVariantUnits TO [ProductFlow_GuardedExecutor];",
    ]);
  });
  it("keeps the staged receipt reconciliation sets continuous", () => {
    const product = load("PRODUCT"),
      variant = load("VARIANT");
    expect(variant.manifest.receiptConstraint.before).toEqual(
      product.manifest.receiptConstraint.after,
    );
    expect(variant.manifest.receiptRead.before).toEqual(product.manifest.receiptRead.after);
    expect(variant.manifest.priorModuleHashes).toEqual(product.manifest.postModuleHashes);
    const schemaIds = Array.from({ length: 65536 }, (_, i) => i - 32768).filter(
      (id) => guardedReceiptProcedureIdSchema.safeParse(id).success,
    );
    const conversions = JSON.parse(
      readFileSync("docs/migrations/drafts/VARIANT-CONVERSION-001.manifest.json", "utf8"),
    );
    expect(conversions.receiptRead.before).toEqual(variant.manifest.receiptRead.after);
    const prices = JSON.parse(
      readFileSync("docs/migrations/drafts/PRICE-API-001.manifest.json", "utf8"),
    );
    expect(prices.receiptRead.before).toEqual(conversions.receiptRead.after);
    const suppliers = JSON.parse(
      readFileSync("docs/migrations/drafts/SUPPLIER-API-001.manifest.json", "utf8"),
    );
    expect(suppliers.receiptRead.before).toEqual(prices.receiptRead.after);
    const batch = JSON.parse(readFileSync(root + "INV-BATCH-001.manifest.json", "utf8"));
    const adjustment = JSON.parse(readFileSync(root + "INV-ADJUST-001.manifest.json", "utf8"));
    expect(batch.receiptProcedureIds).toEqual([...suppliers.receiptConstraint.after, 47]);
    expect(adjustment.receiptProcedureIds).toEqual([...batch.receiptProcedureIds, 48]);
    expect(batch.priorModuleHashes.RecordVerifiedRejection).toBe(
      suppliers.postModuleHashes.RecordVerifiedRejection,
    );
    expect(batch.priorModuleHashes.ReadOperationReceipt).toBe(
      suppliers.postModuleHashes.ReadOperationReceipt,
    );
    expect(adjustment.priorModuleHashes).toEqual(batch.postModuleHashes);
    const productLifecycle = JSON.parse(
      readFileSync(root + "PRODUCT-LIFECYCLE-001.manifest.json", "utf8"),
    );
    const variantLifecycle = JSON.parse(
      readFileSync(root + "VARIANT-LIFECYCLE-001.manifest.json", "utf8"),
    );
    expect(productLifecycle.receiptConstraint.before).toEqual(adjustment.receiptProcedureIds);
    expect(productLifecycle.receiptConstraint.after).toEqual([
      ...adjustment.receiptProcedureIds,
      49,
      50,
    ]);
    expect(variantLifecycle.receiptConstraint.before).toEqual(
      productLifecycle.receiptConstraint.after,
    );
    expect(variantLifecycle.receiptConstraint.after).toEqual([
      ...productLifecycle.receiptConstraint.after,
      51,
      52,
    ]);
    expect(schemaIds).toEqual([...suppliers.receiptRead.after, 47, 48, 49, 50, 51, 52, 53, 54]);
    for (const [name, manifest, readIds] of [
      ["PRODUCT-LIFECYCLE-001", productLifecycle, [...suppliers.receiptRead.after, 47, 48, 49, 50]],
      [
        "VARIANT-LIFECYCLE-001",
        variantLifecycle,
        [...suppliers.receiptRead.after, 47, 48, 49, 50, 51, 52],
      ],
    ] as const) {
      const source = readFileSync(root + name + ".sql", "utf8");
      const constraint = source.match(
        /ADD CONSTRAINT CK_guarded_receipt_procedure CHECK\(([^\n]+)\);/,
      )![1];
      const reader = [...source.matchAll(/EXEC sys\.sp_executesql N'((?:[^']|'')*)';/g)]
        .map((m) => m[1].replaceAll("''", "'"))
        .find((definition) =>
          definition.startsWith("ALTER PROCEDURE guarded.ReadOperationReceipt"),
        )!;
      expect(allowed(constraint)).toEqual(manifest.receiptConstraint.after);
      expect(allowed(reader)).toEqual(readIds);
    }
    expect(
      [
        ...product.manifest.operations,
        ...variant.manifest.operations,
        ...conversions.operations,
        ...productLifecycle.operations,
        ...variantLifecycle.operations,
      ].map((o) => o.code),
    ).toEqual(Object.values(productVariantWriteActions));
  });
  it("uses the same canonical Product and Variant snapshots in one detail read each", async () => {
    const statements: Prisma.Sql[] = [];
    const reader = new SqlServerCatalogManagementReader({
      $queryRaw<T>(statement: Prisma.Sql) {
        statements.push(statement);
        return Promise.resolve([] as T);
      },
    });
    await reader.detail.products(9);
    await reader.detail.variants(9);
    const product = load("PRODUCT").definitions.find((d) =>
      d.startsWith("CREATE PROCEDURE guarded.EditProductMetadata"),
    )!;
    const variant = load("VARIANT").definitions.find((d) =>
      d.startsWith("CREATE PROCEDURE guarded.EditVariantMetadata"),
    )!;
    for (const [statement, definition] of [
      [statements[0].sql, product],
      [statements[1].sql, variant],
    ]) {
      const canonical = (s: string) =>
        s
          .match(
            /HASHBYTES\('SHA2_256',\s*\(SELECT[\s\S]*?FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES\)\),2\)/,
          )![0]
          .replace(/\s+/g, " ");
      expect(canonical(statement)).toBe(canonical(definition));
    }
    expect(statements).toHaveLength(2);
  });
});

describe("independently authorized lifecycle routes", () => {
  it("opens only the approved Product archive and restore routes with their independent grants", async () => {
    vi.mocked(productLifecycleWritesEnabled).mockReturnValue(true);
    for (const [command, operation] of [
      ["archive", "archiveProduct"],
      ["restore", "restoreProduct"],
    ] as const) {
      authorize(true, [productVariantWriteActions[operation]]);
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state }),
            "products",
            ["9", command],
          )
        ).status,
      ).toBe(200);
      expect(executeProductVariant).toHaveBeenLastCalledWith(binding, operation, {
        id: 9,
        expectedState: state.toUpperCase(),
      });
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state }),
            "variants",
            ["9", command],
          )
        ).status,
      ).toBe(404);
      authorize(true, ["catalog.products.update"]);
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state }),
            "products",
            ["9", command],
          )
        ).status,
      ).toBe(403);
      authorize(true, [productVariantWriteActions[operation]]);
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state, active: false }),
            "products",
            ["9", command],
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state }, "https://example.invalid"),
            "products",
            ["9", command],
          )
        ).status,
      ).toBe(403);
    }
  });
  it("opens Variant lifecycle separately and preserves strict identifiers, state and scope", async () => {
    vi.mocked(variantLifecycleWritesEnabled).mockReturnValue(true);
    for (const [command, operation] of [
      ["archive", "archiveVariant"],
      ["restore", "restoreVariant"],
    ] as const) {
      authorize(true, [productVariantWriteActions[operation]]);
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state }),
            "variants",
            ["9", command],
          )
        ).status,
      ).toBe(200);
      expect(executeProductVariant).toHaveBeenLastCalledWith(binding, operation, {
        id: 9,
        expectedState: state.toUpperCase(),
      });
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state }),
            "variants",
            ["invalid", command],
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state, productId: 7 }),
            "variants",
            ["9", command],
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await productVariantManagementWrite(
            request("PATCH", { expectedState: state }),
            "variants",
            ["9", command],
          )
        ).status,
      ).toBe(404);
      authorize(true, ["catalog.variants.update"]);
      expect(
        (
          await productVariantManagementWrite(
            request("POST", { expectedState: state }),
            "variants",
            ["9", command],
          )
        ).status,
      ).toBe(403);
    }
  });
  it("keeps all lifecycle routes unavailable with the owner runtime configuration even with activation flags", async () => {
    const config = await vi.importActual<typeof import("@/server/config/product-variant-writes")>(
      "@/server/config/product-variant-writes",
    );
    try {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
      vi.stubEnv("PRODUCT_FLOW_PRODUCT_WRITES_ENABLED", "1");
      vi.stubEnv("PRODUCT_FLOW_VARIANT_METADATA_WRITES_ENABLED", "1");
      vi.stubEnv("PRODUCT_FLOW_VARIANT_CONVERSION_WRITES_ENABLED", "1");
      vi.stubEnv("PRODUCT_FLOW_PRODUCT_LIFECYCLE_WRITES_ENABLED", "1");
      vi.stubEnv("PRODUCT_FLOW_VARIANT_LIFECYCLE_WRITES_ENABLED", "1");
      vi.stubEnv("PRODUCT_FLOW_MULTILINGUAL_TITLES", "0");
      vi.stubEnv("CATALOG_MANAGEMENT_PREVIEW", "false");
      vi.stubEnv(
        "PRODUCT_FLOW_DB_APP_URL",
        "sqlserver://localhost;database=ProductFlow_Dev;user=sa;password=synthetic-fixture",
      );
      expect(config.productWritesEnabled()).toBe(true);
      expect(config.productLifecycleWritesEnabled()).toBe(false);
      expect(config.variantLifecycleWritesEnabled()).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("uses each exact lifecycle HTTP route and actionable conflict feedback", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => Response.json({ ok: false }, { status: 409 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      for (const [op, path] of [
        ["archiveProduct", "products/9/archive"],
        ["restoreProduct", "products/9/restore"],
        ["archiveVariant", "variants/9/archive"],
        ["restoreVariant", "variants/9/restore"],
      ] as const) {
        const response = await writeProductVariant(op, { id: 9, expectedState: state });
        expect(fetchMock).toHaveBeenLastCalledWith(
          "/api/v1/staff/catalog/management/" + path,
          expect.objectContaining({
            method: "POST",
            body: JSON.stringify({ expectedState: state }),
          }),
        );
        expect(response).toMatchObject({
          ok: false,
          code: "conflict",
          fields: {
            request: [
              op.startsWith("archive")
                ? "lifecycle_archive_conflict"
                : "lifecycle_restore_conflict",
            ],
          },
        });
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("binds the four exact lifecycle procedures and reconciles the original receipt on uncertain completion", async () => {
    for (const [operation, procedure, id] of [
      ["archiveProduct", "guarded.ArchiveProduct", 49],
      ["restoreProduct", "guarded.RestoreProduct", 50],
      ["archiveVariant", "guarded.ArchiveVariant", 51],
      ["restoreVariant", "guarded.RestoreVariant", 52],
    ] as const) {
      const query = vi
        .fn()
        .mockResolvedValueOnce([{ utc: "2026-12-23T12:00:00.1234567" }])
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
      await expect(
        admin.executeProductVariant(binding, operation, { id: 9, expectedState: state }),
      ).resolves.toEqual({ id: 9 });
      expect(query.mock.calls[1]).toContainEqual(expect.objectContaining({ sql: procedure }));
      expect(query.mock.calls[1]).toContainEqual(
        expect.objectContaining({ values: [9, state.toUpperCase()] }),
      );
      expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
      expect(query.mock.calls[2]).toContain(id);
      expect(writer.$transaction).toHaveBeenCalledTimes(2);
    }
  });
  it("rolls back a conflicting lifecycle operation before recording its bound rejection", async () => {
    const states: string[] = [];
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ utc: "2026-12-23T12:00:00.1234567" }])
      .mockResolvedValueOnce([{ contract_version: 1, outcome: 3, reason: "CONFLICT" }])
      .mockResolvedValueOnce([{ contract_version: 1, outcome: 1, reason: "OK", audit_id: 99 }]);
    const writer = {
      $transaction: vi.fn(async (work) => {
        states.push("begin");
        try {
          const result = await work({ $queryRaw: query });
          states.push("commit");
          return result;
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
      admin.executeProductVariant(binding, "archiveProduct", { id: 9, expectedState: state }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(states).toEqual(["begin", "rollback", "begin", "commit"]);
    expect(query.mock.calls[2]).toContain(49);
    expect(query.mock.calls[2]).toContain("catalog.products.archive");
  });
  it("reads Product archive provenance only when its verified lifecycle capability is enabled", async () => {
    const statements: Prisma.Sql[] = [];
    const client = {
      $queryRaw<T>(statement: Prisma.Sql) {
        statements.push(statement);
        return Promise.resolve([] as T);
      },
    };
    await new SqlServerCatalogManagementReader(client).detail.products(9);
    expect(statements[0].sql).not.toContain("deleted_at");
    await new SqlServerCatalogManagementReader(client, undefined, true).detail.products(9);
    expect(statements[1].sql).toContain("p.deleted_at AS deletedAt,p.deleted_by AS deletedBy");
    expect(statements[1].sql).toContain("AS lifecycleExpectedState");
    expect(statements[1].sql).toContain("AS expectedState");
  });
});
