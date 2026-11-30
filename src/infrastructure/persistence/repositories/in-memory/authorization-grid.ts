import type { AuthorizationQuery, AuthorizationRow } from "@/application/dto/authorization";
import { InMemoryReadRepository } from "../generic/in-memory-read-repository";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Applies the shared in-memory grid pipeline to an authorized and redacted projection. */
export function authorizationGrid(rows: readonly AuthorizationRow[], query: AuthorizationQuery) {
  const repository = new InMemoryReadRepository<
    AuthorizationRow,
    AuthorizationRow["id"],
    AuthorizationQuery
  >(async () => new Map(rows.map((row) => [row.id, row])), {
    searchValues: ({ code, label, description }) => [code, label, description ?? ""],
    matchesFilters: (row, filters) =>
      (!filters.status || row.isActive === (filters.status === "active")) &&
      (!filters.classification || row.classification === filters.classification) &&
      (!filters.role || String(row.roleId) === filters.role) &&
      (!filters.permission || String(row.permissionId) === filters.permission),
    compare: (a, b, field) => {
      if (field === "status") return Number(a.isActive) - Number(b.isActive);
      return String(a[field] ?? "").localeCompare(String(b[field] ?? ""), undefined, {
        numeric: true,
      });
    },
    compareTies: (a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }),
  });
  return repository.findMany(query);
}
