import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";
import { Prisma } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AccountType } from "@/domain/entities/account";
import { hasValidActionMappings } from "@/application/services/authorization-service";
import { AuthorizationDirectory } from "@/application/services/authorization-directory";
import { createAuthenticationSecrets } from "@/infrastructure/authentication/authentication-secrets";
import { loadJoseJwtTokenService } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { OrderPricingService, priceUnit } from "@/application/services/order-pricing-service";
import { availableStock, deductFifo } from "@/application/services/order-stock";
import { guardedPasswordSignIn } from "@/infrastructure/persistence/guarded-password-sign-in";
import {
  provisionGuardedAccount,
  type GuardedProvisioningRequest,
} from "@/infrastructure/persistence/guarded-provision-account";
import { digestGuardedRequest } from "@/infrastructure/authentication/guarded-request-digests";
import { readGuardedReceipt } from "@/infrastructure/persistence/guarded-receipt-repository";
import { revokeGuardedSession } from "@/infrastructure/persistence/guarded-revoke-session";
import { rotateGuardedRefresh } from "@/infrastructure/persistence/guarded-rotate-refresh";
import { resolveGuardedSession } from "@/infrastructure/persistence/guarded-session-repository";
import { SqlServerAccountTypeRepository } from "@/infrastructure/persistence/repositories/sql-server/account-type-repository";
import { SqlServerAuthorizationReader } from "@/infrastructure/persistence/repositories/sql-server/authorization-reader";
import { SqlServerCustomerDashboardRepository } from "@/infrastructure/persistence/repositories/sql-server/customer-dashboard-repository";
import { readSqlOrderPricingContext } from "@/infrastructure/persistence/repositories/sql-server/order-pricing-context";
import {
  editSqlOrderDraft,
  insertSqlOrderDraft,
} from "@/infrastructure/persistence/repositories/sql-server/order-draft-writes";
import { persistSqlOrderCommand } from "@/infrastructure/persistence/repositories/sql-server/order-command-writes";
import { SqlOrderUnitOfWork } from "@/infrastructure/persistence/unit-of-work/sql-order-unit-of-work";
import { readSqlOrderSnapshot } from "@/infrastructure/persistence/repositories/sql-server/order-snapshots";
import type { OrderRecord, OrderRevision } from "@/domain/entities/order";
import {
  connectIsolatedSql,
  getIsolatedGuardedSql,
  getIsolatedRuntimeSql,
} from "@/server/composition/isolated-sql-server";
import {
  getIsolatedAuthorization,
  getIsolatedProvisioningQueries,
} from "@/server/composition/application-authentication";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { AuthorizationView } from "@/application/dto/authorization";
import { GuardedCredentials } from "@/server/composition/guarded-credentials";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import { createSqlOrderService } from "@/server/composition/orders";
import { handleAuthenticationRequest } from "@/server/authentication/http";
import { SqlServerOrderCatalog } from "@/infrastructure/persistence/repositories/sql-server/order-catalog";
import { ProductCatalogService } from "@/application/services/product-catalog-service";
import type { CatalogQuery } from "@/application/dto/catalog";
import { SqlServerProfileRepository } from "@/infrastructure/persistence/repositories/sql-server/profile-repository";

it("reads allowlisted personal profiles and denies mismatched associations without writes", async () => {
  const client = await connectIsolatedSql("runtime");
  try {
    const repository = new SqlServerProfileRepository(client);
    const [staff, first, second] = await Promise.all([
      client.user.findUniqueOrThrow({ where: { id: 1 }, select: { name: true, mobile: true } }),
      client.customer.findUniqueOrThrow({ where: { id: 1 }, select: { name: true, code: true } }),
      client.customer.findUniqueOrThrow({ where: { id: 2 }, select: { name: true, code: true } }),
    ]);
    await expect(repository.readOwnProfile(1, AccountType.STAFF, null)).resolves.toEqual({
      name: staff.name,
      verifiedMobile: staff.mobile,
      accountType: AccountType.STAFF,
      customer: null,
    });
    for (const [accountId, customerId, customer] of [
      [4, 1, first],
      [5, 2, second],
    ] as const) {
      const { name, mobile } = await client.user.findUniqueOrThrow({
        where: { id: accountId },
        select: { name: true, mobile: true },
      });
      await expect(
        repository.readOwnProfile(accountId, AccountType.CUSTOMER, customerId),
      ).resolves.toEqual({
        name,
        verifiedMobile: mobile,
        accountType: AccountType.CUSTOMER,
        customer,
      });
    }
    await expect(repository.readOwnProfile(4, AccountType.CUSTOMER, 2)).resolves.toBeNull();
    await expect(repository.readOwnProfile(4, AccountType.STAFF, null)).resolves.toBeNull();
    await expect(repository.readOwnProfile(1007, AccountType.STAFF, null)).resolves.toBeNull();
    await expect(repository.readOwnProfile(1010, AccountType.CUSTOMER, 1003)).resolves.toBeNull();
  } finally {
    await client.$disconnect();
  }
});

it.skipIf(process.env.PRODUCT_FLOW_ML001_ISOLATED_ACCESS !== "1")(
  "verifies ML-EXEC-02 role compatibility and atomic title audit",
  async () => {
    expect(process.env.PRODUCT_FLOW_ML001_ISOLATED_ACCESS).toBe("1");
    expect(process.env.PRODUCT_FLOW_DB_TARGET).toBe("ProductFlow_Dev_ADR26_Isolated");
    const inventory = JSON.parse(readFileSync("data/local/manual-login-accounts.json", "utf8")) as {
      accounts: { id: number; mobile: string; password: string }[];
    };
    const staff = inventory.accounts.find(({ id }) => id === 1001);
    if (!staff?.password)
      throw new Error("Missing the approved isolated synthetic staff credential.");
    const runtime = await connectIsolatedSql("runtime");
    const writer = runtime;
    try {
      const keys = await generateKeyPair("RS256", { extractable: true });
      const jwt = await loadJoseJwtTokenService({
        issuer: "product-flow-ml001-probe",
        audience: "product-flow-ml001-probe",
        activeKeyId: "ml001-probe",
        ttlSeconds: 900,
        privateKey: await exportPKCS8(keys.privateKey),
        publicKey: await exportSPKI(keys.publicKey),
        previousPublicKeys: {},
      });
      const secrets = createAuthenticationSecrets(randomBytes(32));
      const key = randomBytes(32);
      const directory = new AuthorizationDirectory(new SqlServerAccountTypeRepository(runtime));
      const reader = new SqlServerAuthorizationReader(runtime, new Set([staff.id]));
      const credentials = new GuardedCredentials({
        writer,
        secrets,
        jwt,
        receiptKey: key,
        receiptKeyVersion: 1,
        dummyPasswordHash: await secrets.hashPassword(secrets.opaqueToken()),
        findAccount: async (id) =>
          (await directory.classify(await reader.read())).find((user) => user.id === id),
      });
      const signedIn = await credentials.loginWithPassword(
        { mobile: staff.mobile, password: staff.password },
        { source: "isolated-ml001-probe" },
      );
      if (!signedIn.ok)
        throw new Error("Could not establish the isolated synthetic staff session.");
      try {
        const actor = await credentials.administrativeBinding(signedIn.accessToken);
        if (!actor) throw new Error("Could not verify the isolated staff session binding.");
        const rollback = new Error("Intentional ML-EXEC-02 probe rollback.");
        const roleIds: number[] = [];
        const audit = (role: number) => runtime.$queryRaw<
          { action: string; title: string | null }[]
        >`
        SELECT action_code AS action, JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta END,N'$.after.titleEn') AS title
        FROM dbo.authorization_audit WITH (NOLOCK)
        WHERE TRY_CONVERT(int,JSON_VALUE(CASE WHEN ISJSON(safe_delta)=1 THEN safe_delta END,N'$.resourceId'))=${role}
          AND action_code IN(N'role.create',N'role.update')
        ORDER BY id;
      `;
        await expect(
          writer.$transaction(
            async (transaction) => {
              const [clock] = await transaction.$queryRaw<{ utc: string }[]>`
          SELECT CONVERT(varchar(27),SYSUTCDATETIME(),126) AS utc;
        `;
              const suffix = randomUUID().replaceAll("-", "");
              const code = "MLProbe" + suffix;
              type Arg = string | number | boolean | null;
              const result = (
                procedure: Prisma.Sql,
                args: Arg[],
                envelope: ReturnType<typeof digestGuardedRequest>,
              ) =>
                transaction.$queryRaw<
                  { outcome: number; reason: string; resource_id?: number; reconciled?: boolean }[]
                >`
            DECLARE @request_id uniqueidentifier=CONVERT(uniqueidentifier,${envelope.requestId});
            DECLARE @issued_at datetime2(7)=CONVERT(datetime2(7),${envelope.issuedAtUtc},126);
            EXEC ${procedure} @request_id,@issued_at,${envelope.bindingDigest},${envelope.requestDigest},
              ${envelope.keyVersion},${actor.accountId},${actor.sessionReference},${Prisma.join(args)};
          `;
              const envelope = (id: 18 | 19, action: string, args: Arg[]) =>
                digestGuardedRequest(
                  key,
                  {
                    requestId: randomUUID(),
                    issuedAtUtc: clock.utc,
                    procedureId: id,
                    keyVersion: 1,
                  },
                  { ...actor },
                  { action, args },
                );
              const create = Prisma.sql`guarded.CreateRole`;
              const edit = Prisma.sql`guarded.EditRoleMetadata`;
              const legacy: Arg[] = [
                code + "Legacy",
                101,
                code + "Legacy",
                (code + "Legacy").toLowerCase(),
                "",
              ];
              const [legacyRole] = await result(
                create,
                legacy,
                envelope(18, "role.create", legacy),
              );
              expect(legacyRole).toMatchObject({ outcome: 1, reason: "OK" });
              if (!legacyRole.resource_id)
                throw new Error("Legacy role probe did not return an ID.");
              roleIds.push(legacyRole.resource_id);
              const legacyUpdate: Arg[] = [
                legacyRole.resource_id,
                true,
                legacy[2],
                legacy[3],
                "",
                legacy[2],
                legacy[3],
                "",
              ];
              const [legacyEdit] = await result(
                edit,
                legacyUpdate,
                envelope(19, "role.update", legacyUpdate),
              );
              expect(legacyEdit).toMatchObject({ outcome: 1, reason: "OK" });
              const localized: Arg[] = [
                code,
                101,
                code,
                code.toLowerCase(),
                "",
                "\u0646\u0642\u0634",
                "probe title",
              ];
              const request = envelope(18, "role.create", localized);
              const [created] = await result(create, localized, request);
              expect(created).toMatchObject({ outcome: 1, reason: "OK" });
              if (!created.resource_id)
                throw new Error("Localized role probe did not return an ID.");
              roleIds.push(created.resource_id);
              await expect(result(create, localized, request)).resolves.toMatchObject([
                { outcome: 1, reconciled: true, resource_id: created.resource_id },
              ]);
              const cleared: Arg[] = [
                created.resource_id,
                true,
                code,
                code.toLowerCase(),
                "",
                code,
                code.toLowerCase(),
                "",
                false,
                null,
                localized[5],
                true,
                null,
                localized[6],
              ];
              await expect(
                result(edit, cleared, envelope(19, "role.update", cleared)),
              ).resolves.toMatchObject([{ outcome: 1 }]);
              await expect(
                result(edit, cleared, envelope(19, "role.update", cleared)),
              ).resolves.toMatchObject([{ outcome: 3, reason: "CONFLICT" }]);
              await expect(audit(created.resource_id)).resolves.toEqual([
                { action: "role.create", title: "probe title" },
                { action: "role.update", title: null },
              ]);
              throw rollback;
            },
            { isolationLevel: "Serializable", timeout: 15000 },
          ),
        ).rejects.toBe(rollback);
        for (const id of roleIds) {
          await expect(
            runtime.role.findUnique({ where: { id }, select: { id: true } }),
          ).resolves.toBeNull();
          await expect(audit(id)).resolves.toEqual([]);
        }
      } finally {
        await credentials.revoke(undefined, signedIn.refreshToken);
      }
    } finally {
      await runtime.$disconnect();
    }
  },
);

it("queries catalog and customer pages in SQL Server without business writes", async () => {
  const client = await connectIsolatedSql("runtime");
  try {
    const repository = new SqlServerOrderCatalog(client, () => "2026-11-28T12:00:00.000Z");
    await expect(repository.catalogCategories()).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "tea", label: expect.any(String) })]),
    );
    const service = new ProductCatalogService(repository, "retail");
    await expect(service.categories()).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "tea" })]),
    );
    await expect(repository.categories()).resolves.not.toHaveLength(0);
    await expect(repository.customerGroups()).resolves.not.toHaveLength(0);
    const query: CatalogQuery = {
      page: 1,
      pageSize: 10,
      search: "",
      filters: {},
      sortBy: "price",
      sortOrder: "desc",
    };
    const first = await service.browse(query);
    const second = await service.browse({ ...query, page: 2 });
    const beyond = await service.browse({ ...query, page: first.totalPages + 1 });
    expect(first).toMatchObject({ total: 12, totalPages: 2 });
    expect(first.items).toHaveLength(10);
    expect(second.items).toHaveLength(2);
    expect(new Set([...first.items, ...second.items].map(({ id }) => id)).size).toBe(12);
    expect(beyond).toMatchObject({ total: 12, items: [] });
    const prices = [...first.items, ...second.items].map(({ units }) => Number(units[0].price));
    expect(prices).toEqual([...prices].sort((a, b) => b - a));
    expect((await service.browse({ ...query, search: "%" })).total).toBe(0);
    expect((await service.browse({ ...query, search: "62000000100" })).items[0]?.sku).toBe(
      "CF-HOUSE-M",
    );
    expect((await service.browse({ ...query, filters: { category: "tea" } })).total).toBe(3);
    expect(
      (
        await service.browse({
          ...query,
          filters: { category: "tea", categoryScope: "descendants" },
        })
      ).total,
    ).toBe(5);
    expect(
      (
        await service.browse({
          ...query,
          filters: {
            category: "beverages",
            categoryScope: "descendants",
            variant: "green",
            minPrice: "1100000",
            maxPrice: "1200000",
          },
        })
      ).items.map(({ sku }) => sku),
    ).toEqual(["TE-JASMINE"]);
    const fixed = await repository.findCatalog(
      { customerId: 1, sellerId: 2 },
      {
        ...query,
        search: "CF-HOUSE-M",
        filters: { availability: "available" },
      },
    );
    expect(fixed.items[0]?.units[0].priceSource).toBe("fixed");
    expect(fixed.items[0]?.allocatedMilli).toBe("4000000");
    const [selected] = await repository.getProducts(
      1,
      2,
      fixed.items.map(({ id }) => id),
    );
    expect(selected).toEqual(fixed.items[0]);
    const customers = await repository.findCustomers({
      ...query,
      search: "C-1001",
      filters: { type: "business", group: "Wholesale" },
      sortBy: "debt",
    });
    expect(customers).toMatchObject({ total: 1, items: [{ id: 1, creditWarning: true }] });
    expect(customers.items[0]).toEqual(await repository.getCustomer(1));
  } finally {
    await client.$disconnect();
  }
});

it("queries administration pages and enforces the existing authority without business writes", async () => {
  // The trusted application service normally receives this subject from verified session resolution.
  const identity: AuthenticatedIdentity = {
    source: "session",
    user: {
      id: 1,
      name: "",
      mobile: "",
      accountType: AccountType.STAFF,
      roles: [],
      isSuperAdmin: false,
      isActive: true,
    },
  };
  const { queries } = await getIsolatedAuthorization();
  const provisioning = await getIsolatedProvisioningQueries();
  const query = { page: 1, pageSize: 10, sortOrder: "asc", search: "", filters: {} } as const;
  const views: AuthorizationView[] = [
    "roles",
    "permissions",
    "accounts",
    "user-roles",
    "role-permissions",
    "actions",
    "audit",
  ];
  for (const view of views) {
    const first = await queries.list(identity, view, { ...query, sortBy: "id" });
    expect(first.total).toBeGreaterThan(0);
    expect(first.items.length).toBeLessThanOrEqual(10);
    if (first.totalPages > 1) {
      const second = await queries.list(identity, view, { ...query, sortBy: "id", page: 2 });
      expect(second.total).toBe(first.total);
      expect(second.items.some(({ id }) => first.items.some((row) => row.id === id))).toBe(false);
    }
  }
  await expect(
    queries.list(identity, "actions", {
      ...query,
      sortBy: "code",
      search: "order.",
      filters: { classification: "STAFF" },
    }),
  ).resolves.toMatchObject({
    items: expect.arrayContaining([expect.objectContaining({ code: "order.accept" })]),
  });
  const accounts = await provisioning.list(identity, {
    ...query,
    sortBy: "id",
    filters: { classification: AccountType.STAFF },
    search: "Seller",
  });
  expect(accounts.total).toBeGreaterThan(0);
  expect(accounts.items.every((account) => account.classification === AccountType.STAFF)).toBe(
    true,
  );
  const roles = await provisioning.staffRoleOptions(identity, {
    ...query,
    sortBy: "label",
    search: "Seller",
  });
  expect(roles.items).toEqual(
    expect.arrayContaining([expect.objectContaining({ label: "Seller" })]),
  );
  await expect(
    queries.list({ ...identity, user: { ...identity.user, id: 2 } }, "audit", {
      ...query,
      sortBy: "id",
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});

const primary = process.env.PRODUCT_FLOW_DB_TARGET === "ProductFlow_Dev";
const target = primary ? "primary" : "isolated";
const singleLogin = process.env.PRODUCT_FLOW_ML001_ISOLATED_ACCESS === "1";
const unauthorizedDatabases = [
  ...new Set([
    primary ? "ProductFlow_Dev_ADR26_Isolated" : "ProductFlow_Dev",
    ...(process.env.PRODUCT_FLOW_DB_UNRELATED_DATABASES ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean),
  ]),
];

const assignment = readFileSync(
  primary
    ? "docs/database/ssms/guarded/05-assign-cutover-permissions.sql"
    : "docs/database/ssms/access/isolated/05-assign-cutover-permissions.sql",
  "utf8",
);

it(`routes ${target} password authentication through guarded SQL without temporary storage`, async () => {
  const inventory = JSON.parse(readFileSync("data/local/manual-login-accounts.json", "utf8")) as {
    accounts: { id: number; mobile: string; password: string }[];
  };
  const user = inventory.accounts.find(({ id }) => id === 1001);
  if (!user?.password) throw new Error("Missing the approved local synthetic sign-in account.");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("DEV_AUTH_ENABLED", "true");
  vi.stubEnv("DEV_CREDENTIAL_AUTH_ENABLED", "true");
  const origin = "http://127.0.0.1:3005";
  const request = (action: string, value: unknown, cookie?: string) =>
    new NextRequest(origin + "/api/v1/auth/" + action, {
      method: "POST",
      headers: {
        host: "127.0.0.1:3005",
        origin,
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(value),
    });
  try {
    const signIn = await handleAuthenticationRequest(
      request("password", { mobile: user.mobile, password: user.password }),
      "password",
    );
    expect(signIn.status).toBe(200);
    const refresh = signIn.cookies.get("pf-refresh");
    if (!refresh) throw new Error("Guarded sign-in did not issue a refresh cookie.");
    const refreshCookie = `${refresh.name}=${refresh.value}`;
    const logout = await handleAuthenticationRequest(
      request("logout", {}, refreshCookie),
      "logout",
    );
    expect(logout.status).toBe(200);
    const denied = await handleAuthenticationRequest(
      request("refresh", {}, refreshCookie),
      "refresh",
    );
    expect(denied.status).toBe(401);
  } finally {
    vi.unstubAllEnvs();
  }
});
const procedureNames = Array.from(
  assignment.matchAll(
    /GRANT EXECUTE ON OBJECT::(guarded\.\w+) TO \[ProductFlow_GuardedExecutor\];/g,
  ),
  ([, name]) => name,
);
const runtimeWithdrawals = Array.from(
  assignment.matchAll(
    /REVOKE ([A-Z, ]+) ON OBJECT::(dbo\.\w+)(?: \(([^)]+)\))? FROM \[ProductFlow_Runtime\];/g,
  ),
).flatMap(([, permissions, object, columns]) =>
  permissions
    .split(", ")
    .flatMap((permission) =>
      (columns?.split(", ") ?? [null]).map((column) => ({ object, column, permission })),
    ),
);

it.skipIf(!singleLogin)(
  "verifies the isolated single SQL Server application pool and effective permissions",
  async () => {
    expect(process.env.PRODUCT_FLOW_DB_TARGET).toBe("ProductFlow_Dev_ADR26_Isolated");
    const client = await getIsolatedRuntimeSql();
    expect(await getIsolatedGuardedSql()).toBe(client);
    const visible = await client.$queryRaw<{ name: string }[]>`
    SELECT name FROM sys.databases WHERE database_id > 4 AND database_id <> DB_ID();
  `;
    const databases = new Set([...unauthorizedDatabases, ...visible.map(({ name }) => name)]);
    for (const database of databases) {
      const [access] = await client.$queryRaw<{ allowed: number | null }[]>`
      SELECT HAS_DBACCESS(${database}) AS allowed;
    `;
      expect(access?.allowed, `Access to ${database}`).toBe(0);
    }
    expect(new Set(procedureNames).size).toBe(25);
    const granted = await client.$queryRaw<{ name: string }[]>`
    SELECT value AS name FROM OPENJSON(${JSON.stringify(procedureNames)})
    WHERE HAS_PERMS_BY_NAME(value,N'OBJECT',N'EXECUTE')=1;
  `;
    expect(granted.map(({ name }) => name).sort()).toEqual([...procedureNames].sort());
    expect(runtimeWithdrawals).toHaveLength(39);
    const retained = await client.$queryRaw<{ object: string; permission: string }[]>`
    SELECT [object], permission FROM OPENJSON(${JSON.stringify(runtimeWithdrawals)})
    WITH ([object] nvarchar(257), [column] sysname, permission sysname)
    WHERE CASE WHEN [column] IS NULL THEN HAS_PERMS_BY_NAME([object],N'OBJECT',permission)
               ELSE HAS_PERMS_BY_NAME([object],N'OBJECT',permission,[column],N'COLUMN') END = 1;
  `;
    expect(retained).toEqual([]);
    const [rights] = await client.$queryRaw<Record<string, number | null>[]>`
    SELECT HAS_PERMS_BY_NAME(N'guarded',N'SCHEMA',N'EXECUTE') AS schemaExecute,
           HAS_PERMS_BY_NAME(N'dbo._prisma_migrations',N'OBJECT',N'SELECT') AS migrationHistory,
           HAS_PERMS_BY_NAME(N'dbo.guarded_operation_receipts',N'OBJECT',N'UPDATE') AS receiptUpdate,
           HAS_PERMS_BY_NAME(N'dbo.roles',N'OBJECT',N'UPDATE',N'title_fa',N'COLUMN') AS roleTitleUpdate,
           HAS_PERMS_BY_NAME(DB_NAME(),N'DATABASE',N'ALTER') AS databaseAlter;
  `;
    expect(rights).toBeDefined();
    expect(Object.values(rights).some((allowed) => allowed === 1)).toBe(false);
    const catalog = new SqlServerOrderCatalog(client, () => new Date().toISOString(), "fa");
    await expect(catalog.catalogCategories()).resolves.not.toHaveLength(0);
  },
);

it("signs in with password and OTP, rotates refresh and revokes through SQL Server", async () => {
  const inventory = JSON.parse(readFileSync("data/local/manual-login-accounts.json", "utf8")) as {
    accounts: { id: number; mobile: string; password: string }[];
  };
  const testAccount = inventory.accounts.find(({ id }) => id === 1001);
  if (!testAccount?.password)
    throw new Error("Missing the approved local synthetic sign-in account.");
  const runtime = await connectIsolatedSql("runtime");
  let writer: Awaited<ReturnType<typeof connectIsolatedSql>> | undefined;
  try {
    writer = await connectIsolatedSql("guardedWriter");
    const keys = await generateKeyPair("RS256", { extractable: true });
    const jwt = await loadJoseJwtTokenService({
      issuer: "product-flow-isolated-test",
      audience: "product-flow-isolated-test",
      activeKeyId: "isolated-test",
      ttlSeconds: 900,
      privateKey: await exportPKCS8(keys.privateKey),
      publicKey: await exportSPKI(keys.publicKey),
      previousPublicKeys: {},
    });
    const secrets = createAuthenticationSecrets(randomBytes(32));
    const reader = new SqlServerAuthorizationReader(runtime, new Set([testAccount.id]));
    const directory = new AuthorizationDirectory(new SqlServerAccountTypeRepository(runtime));
    const credentials = new GuardedCredentials({
      writer,
      secrets,
      jwt,
      receiptKey: randomBytes(32),
      receiptKeyVersion: 1,
      dummyPasswordHash: await secrets.hashPassword(secrets.opaqueToken()),
      findAccount: async (id) =>
        (await directory.classify(await reader.read())).find((user) => user.id === id),
    });
    const signedIn = await credentials.loginWithPassword(
      {
        mobile: testAccount.mobile,
        password: testAccount.password,
      },
      { source: "isolated-positive-test" },
    );
    if (!signedIn.ok) throw new Error("Guarded synthetic password sign-in was rejected.");
    let activeRefresh: string | undefined = signedIn.refreshToken;
    try {
      const identity = await credentials.resolve(signedIn.accessToken);
      expect(identity?.user.id).toBe(testAccount.id);
      const provisioning = await getIsolatedProvisioningQueries();
      await expect(provisioning.detail(identity, testAccount.id)).resolves.toMatchObject({
        id: testAccount.id,
        classification: AccountType.STAFF,
      });
      const expiredInvite = await provisioning.detail(identity, 1009);
      expect(expiredInvite.invitationExpired).toBe(true);
      const rotated = await credentials.rotate(activeRefresh);
      if (!rotated.ok) throw new Error("Guarded synthetic refresh was rejected.");
      activeRefresh = rotated.refreshToken;
      expect(rotated.sessionId === signedIn.sessionId).toBe(true);
      const actor = await credentials.administrativeBinding(rotated.accessToken);
      if (!actor) throw new Error("Could not verify the isolated staff session.");
      const { id: staffPermissionId } = await runtime.permission.findUniqueOrThrow({
        where: { code: "staff.access" },
        select: { id: true },
      });
      const { id: superAdminPermissionId } = await runtime.permission.findUniqueOrThrow({
        where: { code: "accounts.superAdmin.manage" },
        select: { id: true },
      });
      const activeSuperAdmins = (await directory.classify(await reader.read()))
        .filter(({ isActive, isSuperAdmin }) => isActive && isSuperAdmin)
        .map(({ id }) => id);
      expect(activeSuperAdmins.toSorted((a, b) => a - b)).toEqual([1, actor.accountId]);
      const provisioningRollback = new Error("Intentional provisioning rollback.");
      const suffix = String(randomBytes(3).readUIntBE(0, 3) % 1000000).padStart(6, "0");
      const inviteMobile = "+1998" + suffix + "1";
      const registerMobile = "+1998" + suffix + "2";
      await expect(
        writer.$transaction(
          async (transaction) => {
            const scoped = {
              $transaction: <T>(work: (tx: typeof transaction) => Promise<T>) => work(transaction),
            };
            const key = randomBytes(32);
            const admin = new GuardedAdministration(runtime, scoped, key, 1);
            await expect(
              admin.execute(actor, "account.renewInvitation", { id: expiredInvite.id }),
            ).resolves.toEqual({ id: expiredInvite.id });
            const role = await admin.execute(actor, "role.create", {
              code: "IsolationProbe" + suffix,
              label: "Isolation Probe " + suffix,
              description: "",
              accountTypeId: 101,
            });
            expect(role.id > 0).toBe(true);
            await expect(
              admin.execute(actor, "role.create", {
                code: "IsolationCollision" + suffix,
                label: "isolation probe " + suffix,
                description: "",
                accountTypeId: 101,
              }),
            ).rejects.toMatchObject({ code: "CONFLICT" });
            await expect(
              admin.execute(actor, "assignment.rolePermissionGrant", {
                roleId: role.id,
                permissionId: staffPermissionId,
              }),
            ).resolves.toMatchObject({ id: expect.any(Number) });
            await expect(
              admin.execute(actor, "assignment.rolePermissionGrant", {
                roleId: role.id,
                permissionId: superAdminPermissionId,
              }),
            ).rejects.toMatchObject({ code: "FORBIDDEN" });
            const invited = await admin.execute(actor, "account.provisionStaff", {
              name: "Isolated Pending Staff",
              mobile: inviteMobile,
              roleIds: [role.id],
            });
            const guarded = new GuardedCredentials({
              writer: scoped,
              jwt,
              secrets,
              receiptKey: key,
              receiptKeyVersion: 1,
              dummyPasswordHash: "unused-in-provisioning",
              findAccount: async () => undefined,
            });
            for (const [purpose, mobile] of [
              ["activation", inviteMobile],
              ["registration", registerMobile],
            ] as const) {
              let otp: string | undefined;
              const options = {
                activeKeyId: "isolated-provisioning-probe",
                keys: new Map([
                  ["isolated-provisioning-probe", createAuthenticationSecrets(randomBytes(32))],
                ]),
                bindingKeys: new Map([[1, randomBytes(32)]]),
                bindingVersion: 1,
                delivery: {
                  async send({ code }: { code: string }) {
                    otp = code;
                  },
                },
              };
              const issued = await guarded.requestProvisioningOtp(
                purpose,
                mobile,
                "isolated-provisioning-probe",
                options,
              );
              if (!issued.ok || !otp)
                throw new Error("Isolated provisioning challenge was rejected.");
              const proof = await guarded.verifyProvisioningOtp(
                purpose,
                { mobile, otp },
                {
                  source: "isolated-provisioning-probe",
                  challengeId: issued.id,
                },
                options,
              );
              if (!proof.ok) throw new Error("Isolated provisioning proof was rejected.");
              const password = secrets.opaqueToken();
              const body = {
                mobile,
                password,
                confirmation: password,
                ...(purpose === "registration" ? { name: "Isolated New Customer" } : {}),
              };
              const [reference, , keyVersion] = issued.id.split(".");
              const otherBrowser = [reference, randomBytes(32).toString("base64url"), keyVersion];
              await expect(
                guarded.completeProvisioning(
                  purpose,
                  body,
                  { challengeId: otherBrowser.join("."), token: proof.token },
                  options,
                ),
              ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
              const completed = await guarded.completeProvisioning(
                purpose,
                body,
                {
                  challengeId: issued.id,
                  token: proof.token,
                },
                options,
              );
              if (purpose === "activation") expect(completed.id).toBe(invited.id);
              else expect(completed.id > 0).toBe(true);
            }
            await expect(
              admin.execute(actor, "account.provisionStaff", {
                name: "Isolated Duplicate Mobile",
                mobile: registerMobile,
                roleIds: [role.id],
              }),
            ).rejects.toMatchObject({ code: "CONFLICT" });
            await expect(
              admin.execute(actor, "account.superAdminUpdate", { userId: 1, value: false }),
            ).resolves.toEqual({ id: 1 });
            await expect(
              admin.execute(actor, "account.superAdminUpdate", {
                userId: actor.accountId,
                value: false,
              }),
            ).rejects.toMatchObject({ code: "CONFLICT" });
            throw provisioningRollback;
          },
          { isolationLevel: "Serializable", timeout: 15000 },
        ),
      ).rejects.toBe(provisioningRollback);
      await expect(
        runtime.user.count({ where: { mobile: { in: [inviteMobile, registerMobile] } } }),
      ).resolves.toBe(0);
      await expect(provisioning.detail(identity, expiredInvite.id)).resolves.toEqual(expiredInvite);
      await expect(
        runtime.user.count({ where: { id: { in: activeSuperAdmins }, isSuperAdmin: true } }),
      ).resolves.toBe(activeSuperAdmins.length);
      const admin = new GuardedAdministration(runtime, writer, randomBytes(32), 1);
      for (const [body, reason] of [
        [{ id: 2147483647, name: "Missing isolated probe account" }, "NOT_FOUND"],
        [{ id: 2147483647, name: "" }, "INVALID_INPUT"],
      ] as const) {
        const where = {
          actorId: actor.accountId,
          actionCode: "account.update",
          outcome: "rejected",
          safeDelta: JSON.stringify({ reason }),
        };
        const before = await runtime.authorizationAudit.count({ where });
        await expect(admin.execute(actor, "account.update", body)).rejects.toMatchObject({
          code: reason,
        });
        await expect(runtime.authorizationAudit.count({ where })).resolves.toBe(before + 1);
      }
      await credentials.revoke(undefined, activeRefresh);
      activeRefresh = undefined;
      expect(await credentials.resolve(rotated.accessToken)).toBeNull();
    } finally {
      if (activeRefresh) await credentials.revoke(undefined, activeRefresh);
    }
    let otpCode: string | undefined;
    const otp = {
      activeKeyId: "isolated-otp-test",
      keys: new Map([["isolated-otp-test", createAuthenticationSecrets(randomBytes(32))]]),
      delivery: {
        async send({ code }: { code: string }) {
          otpCode = code;
        },
      },
    };
    const issued = await credentials.requestLoginOtp(
      testAccount.mobile,
      "isolated-positive-test",
      otp,
    );
    if (!issued.ok || !otpCode) throw new Error("Guarded synthetic OTP issue was rejected.");
    const login = { mobile: testAccount.mobile, otp: otpCode };
    const challenge = { source: "isolated-positive-test", challengeId: issued.id };
    const signIns = await Promise.all([
      credentials.loginWithOtp(login, challenge, otp),
      credentials.loginWithOtp(login, challenge, otp),
    ]);
    try {
      const otpSession = signIns.find((result) => result.ok);
      if (!otpSession) throw new Error("Guarded synthetic OTP sign-in was rejected.");
      expect(signIns.filter(({ ok }) => ok)).toHaveLength(1);
      expect((await credentials.resolve(otpSession.accessToken))?.user.id).toBe(testAccount.id);
      const rotations = await Promise.all([
        credentials.rotate(otpSession.refreshToken),
        credentials.rotate(otpSession.refreshToken),
      ]);
      const successor = rotations.find((result) => result.ok);
      if (!successor) throw new Error("Both concurrent refreshes failed.");
      expect(rotations.filter(({ ok }) => ok)).toHaveLength(1);
      expect(await credentials.resolve(successor.accessToken)).toBeNull();
    } finally {
      for (const result of signIns) {
        if (result.ok) await credentials.revoke(undefined, result.refreshToken);
      }
    }
    const recoveryRollback = new Error("Intentional credential recovery rollback.");
    await expect(
      writer.$transaction(
        async (transaction) => {
          const recovery = new GuardedCredentials({
            writer: { $transaction: (work) => work(transaction) },
            secrets,
            jwt,
            receiptKey: randomBytes(32),
            receiptKeyVersion: 1,
            dummyPasswordHash: "unused-in-recovery",
            findAccount: async () => undefined,
          });
          const recoveryKeys = {
            ...otp,
            bindingKeys: new Map([[1, randomBytes(32)]]),
            bindingVersion: 1,
          };
          otpCode = undefined;
          const challenged = await recovery.requestRecoveryOtp(
            testAccount.mobile,
            "isolated-recovery-test",
            recoveryKeys,
          );
          if (!challenged.ok || !otpCode)
            throw new Error("Guarded synthetic recovery challenge was rejected.");
          const verified = await recovery.verifyRecovery(
            { mobile: testAccount.mobile, otp: otpCode },
            { source: "isolated-recovery-test", challengeId: challenged.id },
            recoveryKeys,
          );
          if (!verified.ok) throw new Error("Guarded synthetic recovery proof was rejected.");
          const replacement = await recovery.resetPassword(
            verified.token,
            { password: secrets.opaqueToken() },
            recoveryKeys,
          );
          expect(replacement.ok).toBe(true);
          const replay = await recovery.resetPassword(
            verified.token,
            { password: secrets.opaqueToken() },
            recoveryKeys,
          );
          expect(replay.ok).toBe(false);
          throw recoveryRollback;
        },
        { isolationLevel: "Serializable" },
      ),
    ).rejects.toBe(recoveryRollback);
  } finally {
    await Promise.all([writer?.$disconnect(), runtime.$disconnect()]);
  }
});

it.skipIf(singleLogin).each(["runtime", "guardedWriter"] as const)(
  `verifies ${target} SQL Server privileges over a real %s connection`,
  async (identity) => {
    const client = await connectIsolatedSql(identity);
    try {
      const visible = await client.$queryRaw<{ name: string }[]>`
        SELECT name FROM sys.databases WHERE database_id > 4 AND database_id <> DB_ID();
      `;
      const databases = new Set([...unauthorizedDatabases, ...visible.map(({ name }) => name)]);
      for (const database of databases) {
        const [access] = await client.$queryRaw<{ allowed: number | null }[]>`
          SELECT HAS_DBACCESS(${database}) AS allowed;
        `;
        expect(access?.allowed, `Access to ${database}`).toBe(0);
      }

      const [permission] = await client.$queryRaw<
        { history: number | null; schema_execute: number | null }[]
      >`
        SELECT HAS_PERMS_BY_NAME(N'dbo._prisma_migrations', N'OBJECT', N'SELECT') AS history,
          HAS_PERMS_BY_NAME(N'guarded', N'SCHEMA', N'EXECUTE') AS schema_execute;
      `;
      expect(permission).toBeDefined();
      expect(permission?.history).not.toBe(1);
      expect(permission?.schema_execute).not.toBe(1);
      expect(new Set(procedureNames).size).toBe(25);
      const execution = await client.$queryRaw<{ name: string; allowed: number | null }[]>`
        SELECT value AS name, HAS_PERMS_BY_NAME(value, N'OBJECT', N'EXECUTE') AS allowed
        FROM OPENJSON(${JSON.stringify(procedureNames)});
      `;
      expect(execution).toHaveLength(25);
      expect(execution.filter(({ allowed }) => allowed === 1)).toHaveLength(
        identity === "guardedWriter" ? 25 : 0,
      );
      if (identity === "guardedWriter") {
        const catalog = await client.$queryRaw<{ name: string | null; state: string }[]>`
          SELECT CASE WHEN p.class = 1 AND p.minor_id = 0
                      THEN OBJECT_SCHEMA_NAME(p.major_id) + N'.' + OBJECT_NAME(p.major_id) END AS name,
                 p.state
          FROM sys.database_permissions p
          WHERE p.grantee_principal_id = DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor')
            AND p.permission_name = N'EXECUTE';
        `;
        expect(catalog).toHaveLength(25);
        expect(catalog.every(({ state }) => state === "G")).toBe(true);
        expect(catalog.map(({ name }) => name).sort()).toEqual([...procedureNames].sort());
        const unresolved = await client.$transaction(
          (transaction) =>
            resolveGuardedSession(transaction, {
              accountId: 2147483647,
              sessionReference: "db-r06-isolated-integration-probe",
            }),
          { isolationLevel: "Serializable" },
        );
        expect(unresolved).toBeUndefined();
        const seedCredential = await client.$transaction(
          async (transaction) => {
            const rows = await transaction.$queryRaw<
              { resource_id: number | null; verifier: string | null }[]
            >`
            DECLARE @request_id uniqueidentifier = NEWID();
            EXEC guarded.ReadPasswordVerifier N'+12025550106', ${randomBytes(32)}, ${randomBytes(32)}, @request_id;
          `;
            const [row] = rows;
            return {
              eligible: row?.resource_id === 1001,
              configured: typeof row?.verifier === "string",
            };
          },
          { isolationLevel: "Serializable" },
        );
        expect(seedCredential.eligible).toBe(true);
        expect(seedCredential.configured).toBe(true);
        const [clock] = await client.$queryRaw<{ utc: string }[]>`
          SELECT CONVERT(varchar(27), SYSUTCDATETIME(), 126) AS utc;
        `;
        if (!clock) throw new Error("SQL Server returned no UTC clock row.");
        await client.$transaction(
          async (transaction) => {
            const envelope = () => ({
              issuedAtUtc: clock.utc,
              keyVersion: 1,
              actor: { accountId: 1001, sessionReference: "isolated-missing-staff-session" },
              requestId: randomUUID(),
              bindingDigest: randomBytes(32),
              requestDigest: randomBytes(32),
            });
            const operations: GuardedProvisioningRequest[] = [
              {
                ...envelope(),
                action: "account.provisionStaff",
                input: { name: "Isolated check", mobile: "+12025550199", roleIds: [1] },
              },
              {
                ...envelope(),
                action: "account.provisionCustomer",
                input: { name: "Isolated check", mobile: "+12025550199" },
              },
            ];
            for (const operation of operations) {
              await expect(provisionGuardedAccount(transaction, operation)).resolves.toEqual({
                contract_version: 1,
                outcome: 3,
                reason: "FORBIDDEN",
              });
            }
          },
          { isolationLevel: "Serializable" },
        );
        const passwordProbe = digestGuardedRequest(
          randomBytes(32),
          {
            requestId: randomUUID(),
            issuedAtUtc: clock.utc,
            procedureId: 11,
            keyVersion: 1,
          },
          { kind: "isolated-test" },
          { kind: "unknown-account" },
        );
        const passwordRollback = new Error("Intentional password probe rollback.");
        await expect(
          client.$transaction(
            async (transaction) => {
              const result = await guardedPasswordSignIn(
                transaction,
                { verifyPassword: async () => false },
                "test-dummy",
                {
                  ...passwordProbe,
                  mobile: "+12025550199",
                  password: "isolated-test-password",
                  mobileDigest: randomBytes(32),
                  sourceDigest: randomBytes(32),
                  sessionReference: randomUUID(),
                  successorDigest: randomBytes(32),
                },
              );
              expect(result).toEqual({
                contract_version: 1,
                outcome: 2,
                reason: "UNAUTHENTICATED",
              });
              throw passwordRollback;
            },
            { isolationLevel: "Serializable" },
          ),
        ).rejects.toBe(passwordRollback);
        await expect(readGuardedReceipt(client, passwordProbe)).resolves.toEqual({
          contract_version: 1,
          outcome: 3,
          reason: "NOT_FOUND",
        });
        const refreshProbe = {
          ...passwordProbe,
          requestId: randomUUID(),
          procedureId: 16,
          presentedDigest: randomBytes(32),
          successorDigest: randomBytes(32),
        };
        const refreshRollback = new Error("Intentional refresh probe rollback.");
        await expect(
          client.$transaction(
            async (transaction) => {
              await expect(rotateGuardedRefresh(transaction, refreshProbe)).resolves.toEqual({
                contract_version: 1,
                outcome: 2,
                reason: "UNAUTHENTICATED",
              });
              throw refreshRollback;
            },
            { isolationLevel: "Serializable" },
          ),
        ).rejects.toBe(refreshRollback);
        await expect(readGuardedReceipt(client, refreshProbe)).resolves.toEqual({
          contract_version: 1,
          outcome: 3,
          reason: "NOT_FOUND",
        });
        const requestId = randomUUID();
        const bindingDigest = randomBytes(32);
        const requestDigest = randomBytes(32);
        const request = {
          requestId,
          issuedAtUtc: clock.utc,
          bindingDigest,
          requestDigest,
          keyVersion: 1,
          refreshDigest: randomBytes(32),
          action: "logout" as const,
        };
        const rollback = new Error("Intentional guarded probe rollback.");
        await expect(
          client.$transaction(
            async (transaction) => {
              // No genuine refresh proof is used. Roll back audit and receipt.
              const result = await revokeGuardedSession(transaction, request);
              expect(result).toEqual({ contract_version: 1, outcome: 1, reason: "OK" });
              await expect(revokeGuardedSession(transaction, request)).resolves.toEqual({
                contract_version: 1,
                outcome: 1,
                reason: "OK",
                reconciled: true,
                resource_id: null,
                resource_version: null,
              });
              await expect(
                revokeGuardedSession(transaction, { ...request, bindingDigest: randomBytes(32) }),
              ).resolves.toEqual({ contract_version: 1, outcome: 3, reason: "CONFLICT" });
              throw rollback;
            },
            { isolationLevel: "Serializable" },
          ),
        ).rejects.toBe(rollback);
        await expect(
          readGuardedReceipt(client, {
            requestId,
            issuedAtUtc: clock.utc,
            procedureId: 17,
            bindingDigest,
            requestDigest,
            keyVersion: 1,
          }),
        ).resolves.toEqual({ contract_version: 1, outcome: 3, reason: "NOT_FOUND" });
        return;
      }

      expect(runtimeWithdrawals).toHaveLength(39);
      const retained = await client.$queryRaw<
        { object: string; column: string | null; permission: string }[]
      >`
        SELECT [object], [column], permission
        FROM OPENJSON(${JSON.stringify(runtimeWithdrawals)})
        WITH ([object] nvarchar(257), [column] sysname, permission sysname)
        WHERE CASE WHEN [column] IS NULL THEN HAS_PERMS_BY_NAME([object], N'OBJECT', permission)
          ELSE HAS_PERMS_BY_NAME([object], N'OBJECT', permission, [column], N'COLUMN') END = 1;
      `;
      expect(retained).toEqual([]);
      const [invoices] = await client.$queryRaw<
        { update_allowed: number; delete_allowed: number }[]
      >`
        SELECT HAS_PERMS_BY_NAME(N'dbo.invoices', N'OBJECT', N'UPDATE') AS update_allowed,
               HAS_PERMS_BY_NAME(N'dbo.invoices', N'OBJECT', N'DELETE') AS delete_allowed;
      `;
      expect(invoices).toEqual({ update_allowed: 0, delete_allowed: 0 });
      const references = await new SqlServerAccountTypeRepository(client).list();
      expect(references).toEqual([
        { id: 101, code: AccountType.STAFF, isSystem: true, isActive: true },
        { id: 102, code: AccountType.CUSTOMER, isSystem: true, isActive: true },
      ]);
      const fixtureIds = (
        JSON.parse(readFileSync("data/mock/users.json", "utf8")) as { id: number }[]
      ).map(({ id }) => id);
      expect(fixtureIds).toHaveLength(17);
      const fixtureAccounts = await client.user.findMany({
        where: { id: { in: fixtureIds } },
        select: { id: true },
        orderBy: { id: "asc" },
      });
      expect(fixtureAccounts.map(({ id }) => id)).toEqual(fixtureIds.toSorted((a, b) => a - b));
      const dashboard = new SqlServerCustomerDashboardRepository(client);
      const customer = await dashboard.readDashboard(1001);
      expect(customer?.profile.code).toBe("C-SYNTH-1001");
      expect(customer?.orders.length).toBeLessThanOrEqual(10);
      await expect(dashboard.readDashboard(2147483647)).resolves.toBeNull();
      const authority = await new SqlServerAuthorizationReader(client, new Set([1001])).read();
      expect(hasValidActionMappings(authority)).toBe(true);
      expect(authority.accounts.find(({ id }) => id === 1001)?.isSuperAdmin).toBe(true);
      const orderService = createSqlOrderService(client);
      const seller = authority.accounts.find(({ id }) => id === 1);
      if (!seller) throw new Error("Missing isolated order actor.");
      const orderPage = await orderService.list(
        {
          id: seller.id,
          name: seller.name,
          accountType: AccountType.STAFF,
          isActive: true,
          actions: new Set(["order.list"]),
        },
        "mine",
        {
          page: 1,
          pageSize: 10,
          search: "%nonexistent_isolated_probe%",
          sortBy: "status",
          sortOrder: "asc",
          filters: { from: "1405-01-01", to: "1405-12-29" },
        },
      );
      expect(orderPage).toMatchObject({ items: [], total: 0 });
      const catalogReader = new SqlServerOrderCatalog(client, () => new Date().toISOString());
      const categories = await catalogReader.catalogCategories();
      expect(categories.some(({ code, parent }) => code === "coffee" && parent !== undefined)).toBe(
        true,
      );
      const publicCatalog = await catalogReader.findCatalog(
        { priceList: "retail" },
        {
          page: 1,
          pageSize: 10,
          search: "coffee",
          sortBy: "price",
          sortOrder: "asc",
          filters: { category: "coffee", categoryScope: "descendants" },
        },
      );
      expect(publicCatalog.total).toBeGreaterThan(0);
      const pricing = await client.$transaction(readSqlOrderPricingContext, {
        isolationLevel: "Serializable",
      });
      expect(pricing.catalog.policy.orderPrefix).toBe("PF");
      const { catalog } = pricing;
      const fixedCustomer = catalog.customers.find(({ code }) => code === "C-1001");
      const fixedPrice = catalog.prices.find(({ customerId }) => customerId === fixedCustomer?.id);
      if (!fixedCustomer || !fixedPrice) throw new Error("Missing isolated C-1001 price fixture.");
      expect(catalog.prices.filter(({ priceList }) => priceList !== undefined)).toHaveLength(68);
      expect(catalog.prices.filter(({ customerId }) => customerId !== undefined)).toHaveLength(1);
      expect(priceUnit(catalog, fixedCustomer, fixedPrice.variantId, fixedPrice.unitId)).toEqual({
        price: fixedPrice.amount,
        priceSource: "fixed",
      });
      expect(
        priceUnit(
          catalog,
          { priceList: fixedCustomer.priceList },
          fixedPrice.variantId,
          fixedPrice.unitId,
        ),
      ).toMatchObject({ priceSource: "list" });
      expect(pricing.catalog.variants.some(({ units }) => units.length > 1)).toBe(true);
      expect(pricing.allocations.some(({ remainingMilli }) => BigInt(remainingMilli) > 0n)).toBe(
        true,
      );
      const rollback = new Error("Intentional SQL Server probe rollback.");
      const draftId = randomUUID();
      const beforeAllocations = await client.allocation.findMany({
        where: { sellerId: 1 },
        orderBy: { id: "asc" },
      });
      await expect(
        client.$transaction(
          async (transaction) => {
            const [result] = await transaction.$queryRaw<{ depth: number; status: number }[]>`
              DECLARE @status int;
              EXEC @status = sys.sp_getapplock @Resource = N'ProductFlow.Authorization.v1',
                @LockMode = N'Shared', @LockOwner = N'Transaction', @LockTimeout = 4000,
                @DbPrincipal = N'public';
              SELECT @@TRANCOUNT AS depth, @status AS status;
            `;
            expect(result?.depth).toBe(1);
            expect(result?.status).toBeGreaterThanOrEqual(0);
            const { catalog, allocations } = await readSqlOrderPricingContext(transaction);
            const seller = authority.accounts.find(({ id }) => id === 1);
            const target = catalog.customers.find(
              ({ code, active }) => code === "C-1001" && active,
            );
            const at = new Date().toISOString();
            const price = catalog.prices.find(
              ({ priceList, variantId, unitId }) =>
                priceList === target?.priceList &&
                catalog.variants.some(
                  (variant) =>
                    variant.id === variantId &&
                    variant.active &&
                    variant.units.some(
                      (unit) =>
                        unit.unitId === unitId &&
                        availableStock(catalog, allocations, seller?.id ?? 0, variantId, at) >=
                          BigInt(unit.baseFactor) * 1000n,
                    ) &&
                    catalog.products.some(
                      (product) => product.id === variant.productId && product.active,
                    ),
                ),
            );
            if (!seller || !target || !price)
              throw new Error("Isolated order test fixtures are incomplete.");
            const discount = { kind: "fixed", value: "0" } as const;
            const quote = new OrderPricingService().quote(
              catalog,
              allocations,
              seller.id,
              {
                customerId: target.id,
                lines: [
                  { variantId: price.variantId, unitId: price.unitId, quantity: "1", discount },
                ],
                orderDiscount: discount,
                useCustomerOffer: false,
                notes: "",
              },
              at,
            );
            const customer = {
              id: target.id,
              code: target.code,
              name: target.name,
              priceList: target.priceList,
            };
            const order: OrderRecord = {
              id: draftId,
              number: "PF-TEST-" + draftId,
              creatorId: seller.id,
              creatorName: seller.name,
              customer,
              status: "DRAFT",
              revision: 1,
              total: quote.totals.total,
              createdAt: at,
              updatedAt: at,
            };
            const revision: OrderRevision = {
              orderId: draftId,
              revision: 1,
              customer,
              createdAt: at,
              notes: "",
              orderDiscount: discount,
              useCustomerOffer: false,
              customerOfferBps: 0,
              policy: catalog.policy,
              totals: quote.totals,
            };
            const orderId = await insertSqlOrderDraft(transaction, {
              order,
              revision,
              items: quote.lines.map((line) => ({ ...line, orderId: draftId, revision: 1 })),
              transition: {
                orderId: draftId,
                previous: null,
                next: "DRAFT",
                actorId: seller.id,
                actorName: seller.name,
                at,
                note: "",
              },
              audit: {
                orderId: draftId,
                revision: 1,
                action: "order.create",
                actorId: seller.id,
                at,
              },
            });
            expect(await readSqlOrderSnapshot(transaction, draftId, seller.id)).toMatchObject({
              order: { id: draftId, revision: 1 },
              internalId: orderId,
            });
            await expect(
              readSqlOrderSnapshot(transaction, draftId, seller.id + 1),
            ).resolves.toBeNull();
            expect(await transaction.orderRevision.count({ where: { orderId } })).toBe(1);
            const dashboard = new SqlServerCustomerDashboardRepository(transaction);
            expect((await dashboard.readDashboard(customer.id))?.orders).not.toContainEqual(
              expect.objectContaining({ number: order.number }),
            );
            const otherCustomer = catalog.customers.find(
              ({ id, active }) => id !== customer.id && active,
            );
            if (!otherCustomer) throw new Error("Missing isolated comparison customer.");
            const checkTransitionVisibility = async (
              previous: "DRAFT" | "PENDING",
              next: "PENDING" | "CANCELLED",
              version: bigint,
              visible: boolean,
            ) => {
              await transaction.$executeRaw`SAVE TRANSACTION QaVisibilityProbe;`;
              await persistSqlOrderCommand(transaction, {
                order: { ...order, status: next },
                expectedVersion: version,
                previousStatus: previous,
                transition: {
                  orderId: draftId,
                  previous,
                  next,
                  actorId: seller.id,
                  actorName: seller.name,
                  at,
                  note: "Isolated visibility probe",
                },
                audit: {
                  orderId: draftId,
                  revision: order.revision,
                  actorId: seller.id,
                  action: next === "CANCELLED" ? "order.cancel" : "order.submit",
                  at,
                },
              });
              const profile = await dashboard.readDashboard(customer.id);
              await transaction.$executeRaw`ROLLBACK TRANSACTION QaVisibilityProbe;`;
              expect(profile?.orders.some(({ number }) => number === order.number)).toBe(visible);
            };
            await checkTransitionVisibility("DRAFT", "CANCELLED", 0n, false);
            await checkTransitionVisibility("DRAFT", "PENDING", 0n, false);
            expect(await transaction.statusEvent.count({ where: { orderId } })).toBe(1);
            expect(await transaction.orderItem.count({ where: { revisionRef: { orderId } } })).toBe(
              1,
            );
            order.revision = 2;
            revision.revision = 2;
            await editSqlOrderDraft(transaction, orderId, 0n, {
              order,
              revision,
              items: quote.lines.map((line) => ({ ...line, orderId: draftId, revision: 2 })),
              audit: {
                orderId: draftId,
                revision: 2,
                actorId: seller.id,
                action: "order.edit",
                at,
              },
            });
            expect(await transaction.orderRevision.count({ where: { orderId } })).toBe(2);
            const work = new SqlOrderUnitOfWork(client);
            await work.executeOnTransaction(
              transaction,
              async ({ state }) => {
                expect(state.orders[0]?.revision).toBe(2);
                state.acceptances.push({
                  orderId: draftId,
                  revision: 2,
                  actorId: seller.id,
                  actorName: seller.name,
                  at,
                  note: "Isolated probe",
                });
                state.audit.push({
                  orderId: draftId,
                  revision: 2,
                  actorId: seller.id,
                  action: "order.accept",
                  at,
                });
              },
              {
                actor: {
                  id: seller.id,
                  name: seller.name,
                  isActive: true,
                  accountType: AccountType.STAFF,
                  actions: new Set(["order.accept"]),
                },
                kind: "command",
                orderId: draftId,
              },
            );
            await persistSqlOrderCommand(transaction, {
              order: { ...order, status: "PENDING" },
              expectedVersion: 2n,
              previousStatus: "DRAFT",
              transition: {
                orderId: draftId,
                previous: "DRAFT",
                next: "PENDING",
                actorId: seller.id,
                actorName: seller.name,
                at,
                note: "",
              },
              audit: {
                orderId: draftId,
                revision: 2,
                actorId: seller.id,
                action: "order.submit",
                at,
              },
            });
            expect((await dashboard.readDashboard(customer.id))?.orders).toContainEqual(
              expect.objectContaining({ number: order.number, status: "PENDING" }),
            );
            expect((await dashboard.readDashboard(otherCustomer.id))?.orders).not.toContainEqual(
              expect.objectContaining({ number: order.number }),
            );
            await checkTransitionVisibility("PENDING", "CANCELLED", 3n, true);
            await persistSqlOrderCommand(transaction, {
              order: { ...order, status: "CONFIRMED" },
              expectedVersion: 3n,
              previousStatus: "PENDING",
              transition: {
                orderId: draftId,
                previous: "PENDING",
                next: "CONFIRMED",
                actorId: seller.id,
                actorName: seller.name,
                at,
                note: "",
              },
              invoice: {
                kind: "confirmed",
                number: "INV-TEST-" + draftId,
                orderId: draftId,
                orderNumber: order.number,
                at,
                revision,
                items: quote.lines,
                totals: quote.totals,
              },
              audit: {
                orderId: draftId,
                revision: 2,
                actorId: seller.id,
                action: "order.confirm",
                at,
              },
            });
            expect(await transaction.invoice.count({ where: { orderId } })).toBe(1);
            for (const [previous, next, action, version] of [
              ["CONFIRMED", "PROCESSING", "order.process", 4n],
              ["PROCESSING", "READY", "order.ready", 5n],
            ] as const) {
              await persistSqlOrderCommand(transaction, {
                order: { ...order, status: next },
                expectedVersion: version,
                previousStatus: previous,
                transition: {
                  orderId: draftId,
                  previous,
                  next,
                  actorId: seller.id,
                  actorName: seller.name,
                  at,
                  note: "",
                },
                audit: { orderId: draftId, revision: 2, actorId: seller.id, action, at },
              });
            }
            await work.executeOnTransaction(
              transaction,
              async ({ state }) => {
                const current = state.orders[0];
                if (!current) throw new Error("Missing isolated order at completion.");
                current.status = "COMPLETED";
                deductFifo(catalog, state, seller.id, draftId, quote.lines, at);
                state.invoices.push({
                  kind: "final",
                  number: "INV-TEST-" + draftId,
                  orderId: draftId,
                  orderNumber: order.number,
                  at,
                  revision,
                  items: quote.lines,
                  totals: quote.totals,
                });
                state.history.push({
                  orderId: draftId,
                  previous: "READY",
                  next: "COMPLETED",
                  actorId: seller.id,
                  actorName: seller.name,
                  at,
                  note: "",
                });
                state.audit.push({
                  orderId: draftId,
                  revision: 2,
                  actorId: seller.id,
                  action: "order.complete",
                  at,
                });
              },
              {
                actor: {
                  id: seller.id,
                  name: seller.name,
                  isActive: true,
                  accountType: AccountType.STAFF,
                  actions: new Set(["order.complete"]),
                },
                kind: "command",
                orderId: draftId,
              },
            );
            expect(await transaction.invoice.count({ where: { orderId } })).toBe(2);
            expect(
              await transaction.allocation.findMany({
                where: { sellerId: seller.id },
                orderBy: { id: "asc" },
              }),
            ).not.toEqual(beforeAllocations);
            throw rollback;
          },
          { isolationLevel: "Serializable" },
        ),
      ).rejects.toBe(rollback);
      await expect(client.order.count({ where: { externalId: draftId } })).resolves.toBe(0);
      await expect(
        client.invoice.count({ where: { number: "INV-TEST-" + draftId } }),
      ).resolves.toBe(0);
      await expect(
        client.allocation.findMany({
          where: { sellerId: 1 },
          orderBy: { id: "asc" },
        }),
      ).resolves.toEqual(beforeAllocations);
    } finally {
      await client.$disconnect();
    }
  },
);
