import "server-only";

import { Prisma, type PrismaClient } from "@prisma/client";
import type { AuthorizationView } from "@/application/dto/authorization";
import type { AuthorizationPageReader } from "@/application/services/authorization-queries";
import { gridContains } from "./grid-search";
import type { SqlServerAuthorizationReader } from "./authorization-reader";

const noDescription = Prisma.sql`N'' AS description`;
const noType = Prisma.sql`CAST(NULL AS nvarchar(20)) AS classification`;
const noRole = Prisma.sql`CAST(NULL AS int) AS roleId`;
const noPermission = Prisma.sql`CAST(NULL AS int) AS permissionId`;
const sources: Record<AuthorizationView, Prisma.Sql> = {
  roles: Prisma.sql`
    SELECT r.id, r.code, r.label, r.description, r.active, t.code AS classification,
      ${noRole}, ${noPermission}
    FROM dbo.roles r JOIN dbo.account_types t ON t.id = r.account_type_id`,
  permissions: Prisma.sql`
    SELECT p.id, p.code, p.label, p.description, p.active & t.is_active AS active,
      ${noType}, ${noRole}, ${noPermission}
    FROM dbo.permissions p JOIN dbo.permission_types t ON t.id = p.permission_type_id`,
  accounts: Prisma.sql`
    SELECT u.id, CONVERT(nvarchar(20), u.id) AS code, u.name AS label, ${noDescription},
      CASE WHEN u.status = N'ACTIVE' THEN 1 ELSE 0 END AS active, t.code AS classification,
      ${noRole}, ${noPermission}
    FROM dbo.users u JOIN dbo.account_types t ON t.id = u.account_type_id`,
  "user-roles": Prisma.sql`
    SELECT s.id, r.code, u.name AS label, ${noDescription},
      CASE WHEN s.revoked_at IS NULL AND r.active = 1 AND u.status = N'ACTIVE' THEN 1 ELSE 0 END AS active,
      t.code AS classification, s.role_id AS roleId, ${noPermission}
    FROM (
      SELECT id, user_id, role_id, revoked_at,
        ROW_NUMBER() OVER (PARTITION BY user_id, role_id
          ORDER BY CASE WHEN revoked_at IS NULL THEN 0 ELSE 1 END, granted_at DESC, id DESC) AS position
      FROM dbo.user_roles
    ) s JOIN dbo.users u ON u.id = s.user_id JOIN dbo.roles r ON r.id = s.role_id
        JOIN dbo.account_types t ON t.id = u.account_type_id
    WHERE s.position = 1`,
  "role-permissions": Prisma.sql`
    SELECT s.id, p.code, r.label, ${noDescription},
      CASE WHEN s.revoked_at IS NULL AND r.active = 1 AND p.active = 1 AND pt.is_active = 1 THEN 1 ELSE 0 END AS active,
      t.code AS classification, s.role_id AS roleId, s.permission_id AS permissionId
    FROM (
      SELECT id, role_id, permission_id, revoked_at,
        ROW_NUMBER() OVER (PARTITION BY role_id, permission_id
          ORDER BY CASE WHEN revoked_at IS NULL THEN 0 ELSE 1 END, granted_at DESC, id DESC) AS position
      FROM dbo.role_permissions
    ) s JOIN dbo.roles r ON r.id = s.role_id JOIN dbo.permissions p ON p.id = s.permission_id
        JOIN dbo.permission_types pt ON pt.id = p.permission_type_id
        JOIN dbo.account_types t ON t.id = r.account_type_id
    WHERE s.position = 1`,
  actions: Prisma.sql`
    SELECT a.code AS id, a.code, p.code AS label, ${noDescription},
      a.active & p.active & pt.is_active AS active, t.code AS classification,
      ${noRole}, a.permission_id AS permissionId
    FROM dbo.trusted_actions a JOIN dbo.permissions p ON p.id = a.permission_id
      JOIN dbo.permission_types pt ON pt.id = p.permission_type_id
      LEFT JOIN dbo.account_types t ON t.id = a.account_type_id`,
  audit: Prisma.sql`
    SELECT id, action_code AS code, LOWER(outcome) AS label, ${noDescription},
      CASE WHEN LOWER(outcome) = N'applied' THEN 1 ELSE 0 END AS active,
      ${noType}, ${noRole}, ${noPermission}
    FROM dbo.authorization_audit`,
};
const sorts = {
  code: Prisma.sql`code COLLATE Latin1_General_100_CI_AS_SC`,
  label: Prisma.sql`label COLLATE Latin1_General_100_CI_AS_SC`,
  classification: Prisma.sql`classification`,
  status: Prisma.sql`active`,
  id: Prisma.sql`id`,
};

/** Reuses application-side authorization and safe DTO projections while SQL selects the requested page. */
export function createSqlAuthorizationPage(
  client: PrismaClient,
  reader: SqlServerAuthorizationReader,
): AuthorizationPageReader {
  return (view, query, authorize, projectRows) =>
    client.$transaction(
      async (transaction) => {
        const { filters, search, sortBy, sortOrder, page, pageSize } = query;
        const snapshot = await reader.readOnTransaction(transaction);
        await authorize(snapshot);
        const terms = [Prisma.sql`1 = 1`];
        if (filters.status) terms.push(Prisma.sql`active = ${filters.status === "active" ? 1 : 0}`);
        if (filters.classification)
          terms.push(Prisma.sql`classification = ${filters.classification}`);
        if (filters.role) terms.push(Prisma.sql`roleId = ${Number(filters.role)}`);
        if (filters.permission)
          terms.push(Prisma.sql`permissionId = ${Number(filters.permission)}`);
        if (search) {
          const pattern = gridContains(search);
          terms.push(Prisma.sql`(
          code COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
          label COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
          description COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~')`);
        }
        const rows = Prisma.sql`FROM (${sources[view]}) entries WHERE ${Prisma.join(terms, " AND ")}`;
        const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
        const order =
          sortBy === "id" || (view === "accounts" && sortBy === "code")
            ? Prisma.sql`id ${direction}`
            : Prisma.sql`${sorts[sortBy]} ${direction}, id ASC`;
        const [{ total }] = await transaction.$queryRaw<
          { total: number }[]
        >`SELECT COUNT(*) AS total ${rows};`;
        const ids = await transaction.$queryRaw<{ id: number | string }[]>`
        SELECT id ${rows} ORDER BY ${order}
        OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;`;
        const byId = new Map((await projectRows(snapshot)).map((row) => [row.id, row]));
        const items = ids.map(({ id }) => {
          const row = byId.get(id);
          if (!row) throw new Error("SQL Server returned an unprojectable authorization row.");
          return row;
        });
        return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
      },
      { isolationLevel: "Serializable" },
    );
}
