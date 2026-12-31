import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextRequest } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { afterEach, expect, it, vi } from "vitest";
import {
  customerMobileChange,
  customerMasterSchemas,
  customerMasterQuerySchema,
} from "@/application/validation/customer-master";
import { requireCustomerMaster } from "@/application/services/customer-master";
import {
  AuthorizationError,
  type AuthorizationContext,
} from "@/application/services/authorization-service";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import { AccountType } from "@/domain/entities/account";
import { SqlServerCustomerMasterReader } from "@/infrastructure/persistence/repositories/sql-server/customer-master-reader";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { guardedReceiptProcedureIdSchema } from "@/infrastructure/persistence/guarded-receipt-repository";
import { customerMasterRead, customerMasterWrite } from "@/server/customers/customer-master-http";
import { CustomerMasterScreen } from "@/features/customers/customer-master-screen";
import {
  customerMasterEnabled,
  createCustomerMasterReader,
} from "@/server/composition/customer-master";
import { currentAuthorization } from "@/server/authorization/current";
import { getGuardedAdministration } from "@/server/composition/application-authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
vi.mock("@/server/composition/customer-master", () => ({
  customerMasterEnabled: vi.fn(),
  createCustomerMasterReader: vi.fn(),
}));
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
  name: " Synthetic Customer ",
  businessName: "",
  mobile: "09120000000",
  group: "Retail",
};
const update = {
  id: 8,
  expectedState: "A".repeat(64),
  name: "Synthetic Customer",
  businessName: null,
  group: "Retail",
  priceListId: 1,
};
const authority = (actions: AuthorizationAction[]): AuthorizationContext => ({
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
});
const read = authority(["staff.enter", "customers.read"]);
const write = authority(["staff.enter", "customers.read", "customers.create", "customers.update"]);
afterEach(() => vi.resetAllMocks());

it("validates canonical defaults and mobile aliases without accepting identity, status, account or financial inputs", () => {
  expect(customerMasterSchemas.create.parse(input)).toEqual({
    name: "synthetic customer",
    businessName: null,
    mobile: "+989120000000",
    type: "individual",
    group: "Retail",
  });
  for (const field of [
    "id",
    "code",
    "statusId",
    "customerId",
    "accountId",
    "debt",
    "creditLimit",
    "offerBps",
  ])
    expect(customerMasterSchemas.create.safeParse({ ...input, [field]: 1 }).success).toBe(false);
  expect(customerMasterSchemas.create.safeParse({ ...input, mobile: "invalid" }).success).toBe(
    false,
  );
  expect(
    customerMasterSchemas.update.safeParse({ ...update, expectedState: "invalid" }).success,
  ).toBe(false);
  expect(customerMasterSchemas.update.safeParse({ ...update, statusId: 2 }).success).toBe(false);
  expect(customerMasterSchemas.update.parse(update)).not.toHaveProperty("mobile");
});

it("preserves unchanged and linked mobiles while validating explicit unlinked contact edits", () => {
  const legacy = { linked: false, mobile: "09120000000" };
  expect(customerMobileChange(legacy, legacy.mobile)).toEqual({});
  expect(customerMobileChange({ ...legacy, linked: true }, "09120000001")).toEqual({});
  expect(customerMobileChange({ linked: false, mobile: null }, "")).toEqual({});
  const changed = customerMobileChange(legacy, "09120000001");
  expect(customerMasterSchemas.update.parse({ ...update, ...changed }).mobile).toBe(
    "+989120000001",
  );
  expect(
    customerMasterSchemas.update.safeParse({ ...update, ...customerMobileChange(legacy, "") })
      .success,
  ).toBe(false);
  for (const field of [
    "code",
    "type",
    "customerId",
    "accountId",
    "statusId",
    "debt",
    "creditLimit",
    "offerBps",
  ]) {
    expect(customerMasterSchemas.update.safeParse({ ...update, [field]: 1 }).success).toBe(false);
  }
});

it("requires separate current staff read and create/update authority; selector and portal grants confer no management access", () => {
  expect(() =>
    requireCustomerMaster(authority(["staff.enter", "order.editorOptions", "customer.dashboard"])),
  ).toThrow("FORBIDDEN");
  expect(() => requireCustomerMaster(read)).not.toThrow();
  expect(() => requireCustomerMaster(read, "create")).toThrow("FORBIDDEN");
  expect(() =>
    requireCustomerMaster(authority(["staff.enter", "customers.create"]), "create"),
  ).toThrow("FORBIDDEN");
  expect(() => requireCustomerMaster(write, "update")).not.toThrow();
  expect(() =>
    requireCustomerMaster({ ...write, user: { ...write.user, accountType: AccountType.CUSTOMER } }),
  ).toThrow("FORBIDDEN");
});

it("projects two bounded SQL statements with matching predicates, stable ordering, no financial or account credential fields", async () => {
  const query = vi
    .fn()
    .mockResolvedValueOnce([
      { id: 1, code: "synthetic", name: "synthetic", statusId: 1, expectedState: "A".repeat(64) },
    ])
    .mockResolvedValueOnce([{ total: 1 }]);
  const reader = new SqlServerCustomerMasterReader({ $queryRaw: query });
  const result = await reader.read(
    customerMasterQuerySchema.parse({
      page: "2",
      pageSize: "10",
      search: "_%",
      statusId: "1",
      sortBy: "id",
    }),
  );
  expect(result.total).toBe(1);
  expect(result.items[0].statusId).toBe(1);
  expect(query).toHaveBeenCalledTimes(2);
  const [rows, count] = query.mock.calls.map(([statement]) => statement);
  expect(rows.sql).toContain("OFFSET ? ROWS FETCH NEXT ? ROWS ONLY");
  expect(rows.sql).toContain("ORDER BY c.id ASC OFFSET");
  expect(rows.sql).toContain("HASHBYTES('SHA2_256'");
  expect(count.sql).toContain("c.status_id=?");
  expect(rows.values).toContain("%~_~%%");
  expect(rows.sql).not.toMatch(/c\.debt|c\.credit_limit|credential|u\.mobile/);
});

it("rejects unauthorized reads, unverified runtime, malformed route identity and cross-origin writes before guarded SQL", async () => {
  vi.mocked(currentAuthorization).mockResolvedValue(authority(["staff.enter"]));
  vi.mocked(customerMasterEnabled).mockReturnValue(true);
  const url = "http://localhost:3000/api/v1/staff/customers";
  expect((await customerMasterRead(new NextRequest(url))).status).toBe(403);
  expect(createCustomerMasterReader).not.toHaveBeenCalled();
  vi.mocked(currentAuthorization).mockResolvedValue(write);
  const request = (origin: string, body: unknown) =>
    new NextRequest(url, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  expect(
    (await customerMasterWrite(request("https://example.invalid", input), "create")).status,
  ).toBe(403);
  expect(
    (await customerMasterWrite(request("http://localhost:3000", { ...input, id: 2 }), "create"))
      .status,
  ).toBe(400);
  expect(
    (await customerMasterWrite(request("http://localhost:3000", update), "update", "invalid"))
      .status,
  ).toBe(400);
  vi.mocked(customerMasterEnabled).mockReturnValue(false);
  expect(
    (await customerMasterWrite(request("http://localhost:3000", input), "create")).status,
  ).toBe(404);
  expect(getGuardedAdministration).not.toHaveBeenCalled();
});

it("routes authorized collection, association, create and update requests through their trusted contracts", async () => {
  vi.mocked(currentAuthorization).mockResolvedValue(write);
  vi.mocked(customerMasterEnabled).mockReturnValue(true);
  const page = { items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 };
  const reader = {
    read: vi.fn().mockResolvedValue(page),
    options: vi.fn().mockResolvedValue(page),
  };
  vi.mocked(createCustomerMasterReader).mockResolvedValue(reader);
  const url = "http://localhost:3000/api/v1/staff/customers";
  expect((await customerMasterRead(new NextRequest(url))).status).toBe(200);
  expect(reader.read).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 10 }));
  expect(
    (await customerMasterRead(new NextRequest(url + "/options?kind=groups"), true)).status,
  ).toBe(200);
  expect(reader.options).toHaveBeenCalledWith(expect.objectContaining({ kind: "groups" }));
  const executeCustomerMaster = vi.fn().mockResolvedValue({ id: 8 });
  const runtime = {
    sessions: { administrativeBinding: vi.fn().mockResolvedValue(binding) },
    guardedAdministration: { executeCustomerMaster },
  };
  vi.mocked(getGuardedAdministration).mockResolvedValue(
    runtime as unknown as NonNullable<Awaited<ReturnType<typeof getGuardedAdministration>>>,
  );
  const request = (method: string, value: unknown) =>
    new NextRequest(url, {
      method,
      headers: { origin: "http://localhost:3000", "content-type": "application/json" },
      body: JSON.stringify(value),
    });
  expect((await customerMasterWrite(request("POST", input), "create")).status).toBe(201);
  expect(executeCustomerMaster).toHaveBeenCalledWith(
    binding,
    "create",
    customerMasterSchemas.create.parse(input),
  );
  const { id, ...patch } = update;
  expect((await customerMasterWrite(request("PATCH", patch), "update", String(id))).status).toBe(
    200,
  );
  expect(executeCustomerMaster).toHaveBeenCalledWith(
    binding,
    "update",
    customerMasterSchemas.update.parse(update),
  );
});

it("rejects malformed associations before dispatch and returns guarded duplicate and reference conflicts", async () => {
  vi.mocked(currentAuthorization).mockResolvedValue(write);
  vi.mocked(customerMasterEnabled).mockReturnValue(true);
  const executeCustomerMaster = vi.fn().mockRejectedValue(new AuthorizationError("CONFLICT"));
  const runtime = {
    sessions: { administrativeBinding: vi.fn().mockResolvedValue(binding) },
    guardedAdministration: { executeCustomerMaster },
  };
  vi.mocked(getGuardedAdministration).mockResolvedValue(
    runtime as unknown as NonNullable<Awaited<ReturnType<typeof getGuardedAdministration>>>,
  );
  const create = (body: unknown) =>
    customerMasterWrite(
      new NextRequest("http://localhost:3000/api/v1/staff/customers", {
        method: "POST",
        headers: { origin: "http://localhost:3000", "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      "create",
    );
  for (const invalid of [
    { group: " " },
    { group: "Retail " },
    { priceListId: 0 },
    { priceListId: 1.5 },
  ]) {
    expect((await create({ ...input, ...invalid })).status).toBe(400);
  }
  expect(executeCustomerMaster).not.toHaveBeenCalled();
  for (const conflict of [
    { mobile: "+989120000000" },
    { group: "Unknown" },
    { priceListId: 999 },
  ]) {
    const response = await create({ ...input, ...conflict });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ ok: false, code: "CONFLICT" });
  }
});

it("executes the approved create and update procedure bindings and reconciles a lost commit response", async () => {
  const query = vi
    .fn()
    .mockResolvedValueOnce([{ utc: "2026-12-24T12:00:00.1234567" }])
    .mockResolvedValueOnce([
      { contract_version: 1, outcome: 1, reason: "OK", resource_id: 8, resource_version: 0n },
    ])
    .mockResolvedValueOnce([
      {
        contract_version: 1,
        outcome: 1,
        reason: "OK",
        reconciled: true,
        resource_id: 8,
        resource_version: 0n,
      },
    ]);
  let calls = 0;
  const writer = {
    $transaction: vi.fn(async (work, options) => {
      expect(options.isolationLevel).toBe("Serializable");
      const result = await work({ $queryRaw: query });
      if (++calls === 1) throw Error("Synthetic lost acknowledgement");
      return result;
    }),
  };
  const admin = new GuardedAdministration(
    {} as PrismaClient,
    writer,
    new Uint8Array(32).fill(1),
    1,
  );
  await expect(admin.executeCustomerMaster(binding, "create", input)).resolves.toEqual({ id: 8 });
  expect(query.mock.calls[1]).toContainEqual(
    expect.objectContaining({ sql: "guarded.CreateCustomerMaster" }),
  );
  expect(query.mock.calls[2]).toContain(53);
  expect(query.mock.calls[2][0].join(" ")).toContain("guarded.ReadOperationReceipt");
});

it("rolls back a stale update and writes a separate bound rejection receipt", async () => {
  const states: string[] = [];
  const query = vi
    .fn()
    .mockResolvedValueOnce([{ utc: "2026-12-24T12:00:00.1234567" }])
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
  await expect(admin.executeCustomerMaster(binding, "update", update)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  expect(states).toEqual(["begin", "rollback", "begin", "commit"]);
  expect(query.mock.calls[1]).toContainEqual(
    expect.objectContaining({ sql: "guarded.EditCustomerMaster" }),
  );
  expect(query.mock.calls[2]).toContain(54);
});

it("preserves predecessor pins and checks Customer SQL contracts, all signed SMALLINT receipt IDs and protected columns", () => {
  const path = "docs/migrations/drafts/";
  const manifestBytes = readFileSync(path + "CUSTOMER-MASTER-001.manifest.json");
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  const sql = readFileSync(path + "CUSTOMER-MASTER-001.sql", "utf8");
  const verifier = readFileSync(path + "CUSTOMER-MASTER-001.owner-verify.sql", "utf8");
  const expected = createHash("sha256").update(manifestBytes).digest("hex");
  expect(sql).toContain(expected);
  expect(verifier).toContain(expected);
  const previous = JSON.parse(
    readFileSync(path + "VARIANT-LIFECYCLE-001.category-digest-fix.manifest.json", "utf8"),
  );
  expect(manifest.receiptConstraint.before).toEqual(previous.receiptConstraint.after);
  expect(manifest.receiptConstraint.after).toEqual([...previous.receiptConstraint.after, 53, 54]);
  const schemaIds = Array.from({ length: 65536 }, (_, i) => i - 32768).filter(
    (id) => guardedReceiptProcedureIdSchema.safeParse(id).success,
  );
  expect(schemaIds).toEqual(manifest.receiptRead.after);
  const definitions = Array.from(
    sql.matchAll(/EXEC\s+sys\.sp_executesql\s+N'((?:''|[^'])*)'/gs),
    ([, value]) => value.replaceAll("''", "'"),
  );
  const create = definitions.find((definition) =>
    definition.startsWith("CREATE PROCEDURE guarded.CreateCustomerMaster"),
  )!;
  const edit = definitions.find((definition) =>
    definition.startsWith("CREATE PROCEDURE guarded.EditCustomerMaster"),
  )!;
  for (const definition of [create, edit]) {
    expect(definition).toContain("EXEC guarded.LockBoundary 1");
    expect(definition).toContain("guarded.CustomerByMobile");
    expect(definition).toContain("WHERE mobile IN(@mobile,@national)");
    expect(definition).toContain(
      "[group] COLLATE Latin1_General_100_BIN2=@group COLLATE Latin1_General_100_BIN2",
    );
    expect(definition).toContain(
      "FROM dbo.price_lists WITH(UPDLOCK,HOLDLOCK) WHERE id=@price_list",
    );
    expect(definition).toContain("guarded.StaffAction");
    expect(definition).toContain("guarded.WriteReceipt");
    expect(definition).not.toMatch(
      /INSERT dbo.users|UPDATE dbo.users|DELETE dbo.customers|UPDATE dbo.orders|UPDATE dbo.product_prices/,
    );
  }
  expect(create).toContain("INDEX(UQ_customers_code)");
  expect(edit).toContain("WHERE id<>@customer");
  expect(edit).toContain("@linked=1 AND @has_mobile=1");
  expect(edit).toContain("@state COLLATE Latin1_General_100_BIN2<>@expected_state");
  expect(edit).not.toMatch(
    /UPDATE dbo\.customers SET[^;]*\b(status_id|code|type|debt|credit_limit|offer_bps)=/i,
  );
  expect(manifest.schema).toMatchObject({ newBusinessTables: 0, newBusinessColumns: 0 });
  expect(manifest.businessParityTables).toHaveLength(21);
});

it("renders unavailable and independent create capability without a live connection", () => {
  const client = new QueryClient();
  const markup = (available: boolean, canCreate: boolean) =>
    renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(CustomerMasterScreen, {
          locale: "en",
          actorId: 7,
          available,
          canCreate,
          canUpdate: false,
        }),
      ),
    );
  expect(markup(false, true)).toContain("unavailable pending deployment verification");
  expect(markup(true, false)).not.toContain("Create customer");
  expect(markup(true, true)).toContain("Create customer");
  const source = readFileSync("src/features/customers/customer-master-screen.tsx", "utf8");
  expect(source).toContain("<ConfirmDialog");
  expect(source).toContain("queryClient.invalidateQueries");
  expect(source).not.toContain("location.reload");
});
