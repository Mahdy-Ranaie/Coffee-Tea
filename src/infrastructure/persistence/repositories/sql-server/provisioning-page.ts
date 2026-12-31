import "server-only";

import { UserStatus } from "@/domain/entities/status";
import { Prisma, type PrismaClient } from "@prisma/client";
import type {
  AccountInvitation,
  IProvisioningReader,
} from "@/application/interfaces/account-provisioning-repository";
import type {
  ProvisioningPageReader,
  StaffRolePageReader,
} from "@/application/services/provisioning-queries";
import { gridContains } from "./grid-search";
import type { Locale } from "@/lib/preferences";
import {
  sqlLocalizedTitle,
  sqlTitlePairMatches,
  sqlTitleRelevance,
  titleCollations,
} from "./localized-title";

const sorts = {
  id: Prisma.sql`u.id`,
  label: Prisma.sql`u.name COLLATE Latin1_General_100_CI_AS_SC`,
  status: Prisma.sql`u.status`,
  classification: Prisma.sql`t.code`,
};

/** Pages the exact role IDs already checked for delegation, preserving their safe snapshot fields. */
export function createSqlStaffRolePage(
  client: PrismaClient,
  readLocale?: () => Promise<Locale | undefined>,
): StaffRolePageReader {
  return async (eligible, query) => {
    const { filters, search, sortBy, sortOrder, page, pageSize } = query;
    const empty = { items: [], total: 0, page, pageSize, totalPages: 0 };
    if (
      !eligible.length ||
      (filters.status && filters.status !== "ACTIVE") ||
      (filters.classification && filters.classification !== "STAFF")
    )
      return empty;
    const pattern = gridContains(search);
    const locale = await readLocale?.();
    const title = locale
      ? sqlLocalizedTitle(
          locale,
          Prisma.sql`r.title_fa`,
          Prisma.sql`r.title_en`,
          Prisma.sql`eligible.label`,
        )
      : Prisma.sql`eligible.label`;
    const join = locale ? Prisma.sql`LEFT JOIN dbo.roles r ON r.id = eligible.id` : Prisma.empty;
    const titleSearch = locale
      ? Prisma.sql`OR ${sqlTitlePairMatches(Prisma.sql`r.title_fa`, Prisma.sql`r.title_en`, search, locale)}`
      : Prisma.empty;
    const roles = JSON.stringify(eligible.map(({ id, label }) => ({ id, label })));
    const rows = Prisma.sql`FROM OPENJSON(${roles})
      WITH (id int '$.id', label nvarchar(100) '$.label') eligible ${join}
      WHERE ${search} = N'' OR CONVERT(nvarchar(20), eligible.id) LIKE ${pattern} ESCAPE '~'
        OR eligible.label COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' ${titleSearch}`;
    const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const relevance =
      locale && search && sortBy === "id" && sortOrder === "asc"
        ? Prisma.sql`${sqlTitleRelevance([Prisma.sql`r.title_fa`], [Prisma.sql`r.title_en`], search, locale)} ASC,`
        : Prisma.empty;
    const order =
      sortBy === "label"
        ? Prisma.sql`${title} COLLATE ${titleCollations[locale ?? "en"]} ${direction}, eligible.id ASC`
        : sortBy === "id"
          ? Prisma.sql`${relevance} eligible.id ${direction}`
          : Prisma.sql`eligible.id ASC`;
    return client.$transaction(
      async (transaction) => {
        const [{ total }] = await transaction.$queryRaw<
          { total: number }[]
        >`SELECT COUNT(*) AS total ${rows};`;
        const ids = await transaction.$queryRaw<{ id: number; title: string }[]>`
        SELECT eligible.id, ${title} AS title ${rows} ORDER BY ${order}
        OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;`;
        const byId = new Map(eligible.map((role) => [role.id, role]));
        const items = ids.map(({ id, title }) => {
          const role = byId.get(id);
          if (!role) throw new Error("SQL Server returned a role outside the delegated scope.");
          return locale ? { ...role, label: title } : role;
        });
        return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
      },
      { isolationLevel: "Serializable" },
    );
  };
}

/** Counts and selects a page after authorizing against the directory on the same connection. */
export function createSqlProvisioningPage(
  client: PrismaClient,
  readDirectory: (
    transaction: Prisma.TransactionClient,
  ) => ReturnType<IProvisioningReader["readProvisioningDirectory"]>,
  readLocale?: () => Promise<Locale | undefined>,
  readInvitations?: (
    transaction: Prisma.TransactionClient,
    ids: number[],
  ) => Promise<readonly AccountInvitation[]>,
): ProvisioningPageReader {
  return (query, authorize, projectRows) =>
    client.$transaction(
      async (transaction) => {
        const { filters, search, sortBy, sortOrder, page, pageSize } = query;
        const snapshot = await readDirectory(transaction);
        await authorize(snapshot);
        const locale = await readLocale?.();
        const terms = [Prisma.sql`t.active = 1`];
        if (filters.status) terms.push(Prisma.sql`u.status = ${UserStatus[filters.status].code}`);
        if (filters.classification) terms.push(Prisma.sql`t.code = ${filters.classification}`);
        if (search) {
          const pattern = gridContains(search);
          const titleSearch = locale
            ? Prisma.sql`OR ${sqlTitlePairMatches(Prisma.sql`r.title_fa`, Prisma.sql`r.title_en`, search, locale)}`
            : Prisma.empty;
          terms.push(Prisma.sql`(
          CONVERT(nvarchar(20), u.id) LIKE ${pattern} ESCAPE '~' OR
          u.name COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR EXISTS (
            SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id = ur.role_id
            WHERE ur.user_id = u.id AND ur.revoked_at IS NULL AND r.active = 1
              AND r.account_type_id = u.account_type_id
              AND (r.label COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' ${titleSearch})
          ))`);
        }
        const rows = Prisma.sql`FROM dbo.users u JOIN dbo.account_types t ON t.id = u.account_type_id
        WHERE ${Prisma.join(terms, " AND ")}`;
        const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
        const [{ total }] = await transaction.$queryRaw<
          { total: number }[]
        >`SELECT COUNT(*) AS total ${rows};`;
        const order =
          sortBy === "id"
            ? Prisma.sql`u.id ${direction}`
            : Prisma.sql`${sorts[sortBy]} ${direction}, u.id ASC`;
        const ids = await transaction.$queryRaw<{ id: number }[]>`
        SELECT u.id ${rows} ORDER BY ${order}
        OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;`;
        const selected = ids.map(({ id }) => id);
        const directory = readInvitations
          ? { ...snapshot, invitations: await readInvitations(transaction, selected) }
          : snapshot;
        const byId = new Map(
          (await projectRows(directory, new Set(selected))).map((row) => [row.id, row]),
        );
        const items = ids.map(({ id }) => {
          const row = byId.get(id);
          if (!row) throw new Error("SQL Server returned an unprojectable account row.");
          return row;
        });
        return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
      },
      { isolationLevel: "Serializable" },
    );
}
