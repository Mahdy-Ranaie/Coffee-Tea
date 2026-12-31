import "server-only";

import { UserStatus } from "@/domain/entities/status";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { ScopedAssignmentPageReader } from "@/application/services/authorization-queries";
import { assignmentModulesByPrefix } from "@/application/services/assignment-rows";
import type { SqlServerAuthorizationReader } from "./authorization-reader";
import { gridContains } from "./grid-search";
import { sqlLocalizedTitle, titleCollations } from "./localized-title";

/** Applies assignment-tab filters and pagination after checking visibility in the same transaction. */
export function createSqlAssignmentPage(
  client: PrismaClient,
  reader: SqlServerAuthorizationReader,
): ScopedAssignmentPageReader {
  return (view, query, locale, prepare) =>
    client.$transaction(
      async (transaction) => {
        const permissions = view === "permission-assignments";
        const { filters, search, sortBy, sortOrder, page, pageSize } = query;
        const scope = await prepare(
          await reader.readOnTransaction(transaction, permissions ? locale : undefined, false),
        );
        const empty = { items: [], total: 0, page, pageSize, totalPages: 0 };
        if (
          permissions
            ? !scope.permissionIds?.length || filters.classification
            : (filters.classification && filters.classification !== scope.classification) ||
              filters.permission ||
              filters.module ||
              filters.permissionType
        )
          return empty;

        const roleId = Number(filters.role);
        const active = permissions
          ? Prisma.sql`(p.active & pt.is_active)`
          : Prisma.sql`CASE WHEN u.status = ${UserStatus.ACTIVE.code} THEN 1 ELSE 0 END`;
        const code = permissions ? Prisma.sql`p.code` : Prisma.sql`CONVERT(nvarchar(20), u.id)`;
        const label = permissions ? Prisma.sql`p.label` : Prisma.sql`u.name`;
        const id = permissions ? Prisma.sql`p.id` : Prisma.sql`u.id`;
        const assignment = permissions
          ? Prisma.sql`SELECT 1 FROM dbo.role_permissions link
          WHERE link.role_id = ${roleId} AND link.permission_id = p.id AND link.revoked_at IS NULL`
          : Prisma.sql`SELECT 1 FROM dbo.user_roles link
          WHERE link.role_id = ${roleId} AND link.user_id = u.id AND link.revoked_at IS NULL`;
        const from = permissions
          ? Prisma.sql`FROM dbo.permissions p JOIN dbo.permission_types pt ON pt.id = p.permission_type_id
          JOIN OPENJSON(${JSON.stringify(scope.permissionIds)}) WITH (id int '$') allowed ON allowed.id = p.id`
          : Prisma.sql`FROM dbo.users u`;
        const terms = [
          permissions ? Prisma.sql`1 = 1` : Prisma.sql`u.account_type_id = ${scope.accountTypeId}`,
        ];
        if (filters.status)
          terms.push(Prisma.sql`${active} = ${filters.status === "active" ? 1 : 0}`);
        if (filters.assignment)
          terms.push(
            filters.assignment === "assigned"
              ? Prisma.sql`EXISTS (${assignment})`
              : Prisma.sql`NOT EXISTS (${assignment})`,
          );
        if (filters.permission) terms.push(Prisma.sql`p.id = ${Number(filters.permission)}`);
        if (filters.permissionType) terms.push(Prisma.sql`pt.code = ${filters.permissionType}`);
        if (filters.module) {
          const prefixes = Object.entries(assignmentModulesByPrefix)
            .filter(([, module]) => filters.module === "other" || module === filters.module)
            .map(([prefix]) => prefix);
          if (!prefixes.length) return empty;
          const prefix = Prisma.sql`LEFT(p.code, CHARINDEX(N'.', p.code + N'.') - 1) COLLATE Latin1_General_100_BIN2`;
          terms.push(
            filters.module === "other"
              ? Prisma.sql`${prefix} NOT IN (${Prisma.join(prefixes)})`
              : Prisma.sql`${prefix} IN (${Prisma.join(prefixes)})`,
          );
        }
        if (search) {
          const pattern = gridContains(search.normalize("NFC"));
          const columns = permissions
            ? [
                code,
                label,
                Prisma.sql`p.description`,
                ...(locale ? [Prisma.sql`p.title_fa`, Prisma.sql`p.title_en`] : []),
              ]
            : [code, label];
          terms.push(
            Prisma.sql`(${Prisma.join(
              columns.map(
                (column) =>
                  Prisma.sql`${column} COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~'`,
              ),
              " OR ",
            )})`,
          );
        }
        const rows = Prisma.sql`${from} WHERE ${Prisma.join(terms, " AND ")}`;
        const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
        const display =
          permissions && locale
            ? sqlLocalizedTitle(locale, Prisma.sql`p.title_fa`, Prisma.sql`p.title_en`, label)
            : label;
        const sort =
          sortBy === "status"
            ? active
            : sortBy === "label"
              ? Prisma.sql`${display} COLLATE ${titleCollations[locale ?? "en"]}`
              : sortBy === "code" && permissions
                ? Prisma.sql`p.code COLLATE Latin1_General_100_CI_AS_SC`
                : id;
        const order =
          sortBy === "classification"
            ? Prisma.sql`${id} ASC`
            : Prisma.sql`${sort} ${direction}${sort === id ? Prisma.empty : Prisma.sql`, ${id} ASC`}`;
        const [{ total }] = await transaction.$queryRaw<{ total: number }[]>`
      SELECT COUNT(*) AS total ${rows};`;
        if (total === 0 || (page - 1) * pageSize >= total)
          return { ...empty, total, totalPages: Math.ceil(total / pageSize) };
        const ids = await transaction.$queryRaw<{ id: number }[]>`
      SELECT ${id} AS id ${rows} ORDER BY ${order}
      OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;`;
        const projected = new Map(
          scope.project(new Set(ids.map(({ id }) => id))).map((row) => [row.id, row]),
        );
        const items = ids.map(({ id }) => {
          const row = projected.get(id);
          if (!row) throw new Error("SQL Server returned an unprojectable assignment row.");
          return row;
        });
        return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
      },
      { isolationLevel: "Serializable" },
    );
}
