import "server-only";

import { Prisma, type PrismaClient } from "@prisma/client";
import type { IProvisioningReader } from "@/application/interfaces/account-provisioning-repository";
import type {
  ProvisioningPageReader,
  StaffRolePageReader,
} from "@/application/services/provisioning-queries";
import { gridContains } from "./grid-search";

const sorts = {
  id: Prisma.sql`u.id`,
  label: Prisma.sql`u.name COLLATE Latin1_General_100_CI_AS_SC`,
  status: Prisma.sql`u.status`,
  classification: Prisma.sql`t.code`,
};

/** Pages the exact role IDs already checked for delegation, preserving their safe snapshot fields. */
export function createSqlStaffRolePage(client: PrismaClient): StaffRolePageReader {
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
    const roles = JSON.stringify(eligible.map(({ id, label }) => ({ id, label })));
    const rows = Prisma.sql`FROM OPENJSON(${roles})
      WITH (id int '$.id', label nvarchar(100) '$.label')
      WHERE ${search} = N'' OR CONVERT(nvarchar(20), id) LIKE ${pattern} ESCAPE '~'
        OR label COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~'`;
    const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const order =
      sortBy === "label"
        ? Prisma.sql`label COLLATE Latin1_General_100_CI_AS_SC ${direction}, id ASC`
        : sortBy === "id"
          ? Prisma.sql`id ${direction}`
          : Prisma.sql`id ASC`;
    return client.$transaction(
      async (transaction) => {
        const [{ total }] = await transaction.$queryRaw<
          { total: number }[]
        >`SELECT COUNT(*) AS total ${rows};`;
        const ids = await transaction.$queryRaw<{ id: number }[]>`
        SELECT id ${rows} ORDER BY ${order}
        OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;`;
        const byId = new Map(eligible.map((role) => [role.id, role]));
        const items = ids.map(({ id }) => {
          const role = byId.get(id);
          if (!role) throw new Error("SQL Server returned a role outside the delegated scope.");
          return role;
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
): ProvisioningPageReader {
  return (query, authorize, projectRows) =>
    client.$transaction(
      async (transaction) => {
        const { filters, search, sortBy, sortOrder, page, pageSize } = query;
        const snapshot = await readDirectory(transaction);
        await authorize(snapshot);
        const terms = [Prisma.sql`t.active = 1`];
        if (filters.status) terms.push(Prisma.sql`u.status = ${filters.status}`);
        if (filters.classification) terms.push(Prisma.sql`t.code = ${filters.classification}`);
        if (search) {
          const pattern = gridContains(search);
          terms.push(Prisma.sql`(
          CONVERT(nvarchar(20), u.id) LIKE ${pattern} ESCAPE '~' OR
          u.name COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR EXISTS (
            SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.id = ur.role_id
            WHERE ur.user_id = u.id AND ur.revoked_at IS NULL AND r.active = 1
              AND r.account_type_id = u.account_type_id
              AND r.label COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~'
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
        const byId = new Map((await projectRows(snapshot)).map((row) => [row.id, row]));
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
