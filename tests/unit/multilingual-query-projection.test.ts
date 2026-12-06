import { Prisma, type PrismaClient } from "@prisma/client";
import { expect, it, vi } from "vitest";
import type { CatalogQuery } from "@/application/dto/catalog";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { SqlServerAccountTypeRepository } from "@/infrastructure/persistence/repositories/sql-server/account-type-repository";
import { createSqlAuthorizationPage } from "@/infrastructure/persistence/repositories/sql-server/authorization-page";
import type { SqlServerAuthorizationReader } from "@/infrastructure/persistence/repositories/sql-server/authorization-reader";
import { readSqlCatalogPage } from "@/infrastructure/persistence/repositories/sql-server/catalog-page";
import { SqlServerOrderCatalog } from "@/infrastructure/persistence/repositories/sql-server/order-catalog";
import { SqlServerProfileRepository } from "@/infrastructure/persistence/repositories/sql-server/profile-repository";
import {
  createSqlProvisioningPage,
  createSqlStaffRolePage,
} from "@/infrastructure/persistence/repositories/sql-server/provisioning-page";

/** Captures the composed SQL and bound values without opening a connection. */
function captureQueries() {
  const queries: Prisma.Sql[] = [];
  const transaction = {
    $queryRaw: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
      queries.push(Prisma.sql(strings, ...values));
      return Promise.resolve(
        queries.at(-1)?.sql.trimStart().startsWith("SELECT COUNT(*)") ? [{ total: 0 }] : [],
      );
    }),
    priceList: { findUnique: vi.fn().mockResolvedValue({ id: 1 }) },
  };
  const client = {
    ...transaction,
    $transaction: (work: (tx: typeof transaction) => Promise<unknown>) => work(transaction),
  } as unknown as PrismaClient;
  return { client, queries };
}

const page = {
  search: "\u064a\u0643%",
  filters: {},
  page: 2,
  pageSize: 5,
  sortOrder: "asc",
} as const;

it("binds the selected role and counts non-revoked links independently of effective status", async () => {
  const { client, queries } = captureQueries();
  const reader = {
    readOnTransaction: vi.fn().mockResolvedValue({}),
  } as unknown as SqlServerAuthorizationReader;
  const read = createSqlAuthorizationPage(client, reader);
  const selection = { ...page, search: "", filters: { role: "201" }, sortBy: "id" } as const;
  await read(
    "roles",
    selection,
    async () => {},
    async () => [],
  );
  await read(
    "user-roles",
    selection,
    async () => {},
    async () => [],
    true,
  );
  await read(
    "role-permissions",
    selection,
    async () => {},
    async () => [],
    true,
  );
  expect(queries[0].sql).toContain("r.id AS roleId");
  for (const index of [0, 2, 4]) {
    expect(queries[index].sql).toContain("roleId = ?");
    expect(queries[index].values).toEqual([201]);
  }
  for (const index of [2, 4]) {
    expect(queries[index].sql).toContain("entries.revoked_at IS NULL");
    expect(queries[index].sql).not.toContain("entries.active = ?");
  }
});

it.each([undefined, "fa"] as const)(
  "matches legacy category labels without folding codes in mode %s",
  async (locale) => {
    const { client, queries } = captureQueries();
    await readSqlCatalogPage(
      client,
      { priceList: "retail" },
      { ...page, search: "", sortBy: "name", filters: { category: "ExactCode" } },
      new Date(0),
      true,
      locale,
    );
    expect(queries[0].sql).toContain("c.label COLLATE Latin1_General_100_CI_AS_SC = ?");
    expect(queries[0].values).toContain("exactcode");
    if (locale) {
      expect(queries[0].sql).toContain("by_code.code = ?");
      expect(queries[0].values.filter((value) => value === "ExactCode")).toHaveLength(2);
    }
  },
);

it("binds a normalized customer group with a case-insensitive SQL comparison", async () => {
  const { client, queries } = captureQueries();
  const catalog = new SqlServerOrderCatalog(client, () => new Date(0).toISOString());
  await catalog.findCustomers({
    ...page,
    search: "",
    sortBy: "name",
    filters: { group: " WholESALE " },
  });
  expect(queries).toHaveLength(2);
  for (const query of queries) {
    expect(query.sql).toContain("[group] COLLATE Latin1_General_100_CI_AS_SC = ?");
    expect(query.values).toContain("wholesale");
  }
});

it.each([undefined, "fa"] as const)("gates catalog SQL for locale %s", async (locale) => {
  const { client, queries } = captureQueries();
  const query: CatalogQuery = { ...page, sortBy: "name", filters: { variant: page.search } };
  await readSqlCatalogPage(client, { priceList: "retail" }, query, new Date(0), false, locale);
  expect(queries).toHaveLength(2);
  const [count, rows] = queries;
  expect(rows.sql).toMatch(/v\.id ASC\s+OFFSET \? ROWS FETCH NEXT \? ROWS ONLY/);
  expect(rows.values.slice(-2)).toEqual([5, 5]);
  if (locale) {
    expect(count.sql).toContain("u.title_fa");
    expect(count.sql).toContain("u.title_en");
    expect(count.values).toContain("%\u06cc\u06a9~%%");
    expect(rows.sql).toMatch(/CASE WHEN[\s\S]+p\.title_fa[\s\S]+p\.title_en/);
    expect(rows.sql).toContain("COLLATE Persian_100_CI_AS");
  } else {
    expect(count.sql + rows.sql).not.toMatch(/title_fa|title_en/);
  }
});

it.each([undefined, "fa"] as const)(
  "gates administrative and profile SQL for locale %s",
  async (locale) => {
    const { client, queries } = captureQueries();
    const readLocale = async () => locale;
    const authorization = {
      readOnTransaction: vi.fn().mockResolvedValue({}),
    } as unknown as SqlServerAuthorizationReader;
    const authorize = vi.fn(async () => {});
    await createSqlAuthorizationPage(client, authorization, readLocale)(
      "roles",
      { ...page, sortBy: "status", filters: { status: "active" } },
      authorize,
      async () => [],
    );
    await createSqlProvisioningPage(client, vi.fn().mockResolvedValue({}), readLocale)(
      { ...page, sortBy: "id" },
      authorize,
      async () => [],
    );
    await createSqlStaffRolePage(client, readLocale)(
      [
        {
          id: 201,
          label: "Admin",
          status: AccountStatus.ACTIVE,
          classification: AccountType.STAFF,
          roles: [],
          isSuperAdmin: false,
        },
      ],
      { ...page, sortBy: "label" },
    );
    await new SqlServerProfileRepository(client, Boolean(locale)).readOwnProfile(
      1,
      AccountType.STAFF,
      null,
    );

    expect(authorize).toHaveBeenCalledTimes(2);
    expect(queries).toHaveLength(7);
    expect(queries[0].sql).toContain("entries.active = ?");
    expect(queries[1].sql).toMatch(/ORDER BY\s+entries.active ASC, entries.id ASC/);
    if (locale) expect(queries[1].sql).toContain("titles.title_fa AS titleFa");
    for (const { sql } of queries) {
      if (locale) {
        expect(sql).toContain("title_fa");
        expect(sql).toContain("title_en");
      } else {
        expect(sql).not.toMatch(/title_fa|title_en/);
      }
    }
  },
);

it("keeps the original role label and returns exact editable titles with the localized display", async () => {
  const role = { id: 201, code: "Admin", label: "Admin", isActive: true };
  const queryRaw = vi
    .fn()
    .mockResolvedValueOnce([{ total: 1 }])
    .mockResolvedValueOnce([
      {
        id: role.id,
        displayLabel: "مدیر",
        classificationTitle: "کارمند",
        titleFa: "مدیر",
        titleEn: null,
      },
    ]);
  const client = {
    $transaction: (work: (tx: { $queryRaw: typeof queryRaw }) => Promise<unknown>) =>
      work({ $queryRaw: queryRaw }),
  } as unknown as PrismaClient;
  const reader = {
    readOnTransaction: vi.fn().mockResolvedValue({}),
  } as unknown as SqlServerAuthorizationReader;
  const results = await createSqlAuthorizationPage(client, reader, async () => "fa")(
    "roles",
    { ...page, page: 1, sortBy: "label" },
    async () => {},
    async () => [role],
  );
  expect(results).toMatchObject({
    total: 1,
    totalPages: 1,
    items: [
      {
        ...role,
        displayLabel: "مدیر",
        classificationTitle: "کارمند",
        roleTitles: { titleFa: "مدیر", titleEn: null },
      },
    ],
  });
});

it.each([undefined, "fa"] as const)(
  "reads classification titles only for locale %s",
  async (locale) => {
    const row = { id: 101, code: AccountType.STAFF, isSystem: true, active: true };
    const titles = { titleFa: "کارمند", titleEn: null };
    const findMany = vi.fn().mockResolvedValue([locale ? { ...row, ...titles } : row]);
    const repository = new SqlServerAccountTypeRepository({
      accountType: { findMany },
    } as unknown as Pick<PrismaClient, "accountType">);
    await expect(repository.list(locale)).resolves.toEqual([
      {
        id: 101,
        code: AccountType.STAFF,
        isSystem: true,
        isActive: true,
        ...(locale ? { titles } : {}),
      },
    ]);
    if (locale)
      expect(findMany.mock.calls[0][0].select).toMatchObject({ titleFa: true, titleEn: true });
    else expect(findMany.mock.calls[0][0].select).not.toHaveProperty("titleFa");
  },
);
