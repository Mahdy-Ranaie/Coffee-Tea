import type { AccountAdminRow, AccountQuery } from "@/application/dto/provisioning";
import { InMemoryReadRepository } from "../generic/in-memory-read-repository";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Applies bounded grid search, filters, counts and stable ordering to an already authorized directory. */
export function provisioningGrid(rows: readonly AccountAdminRow[], query: AccountQuery) {
  const repository = new InMemoryReadRepository<AccountAdminRow, number, AccountQuery>(
    async () => new Map(rows.map((row) => [row.id, row])),
    {
      searchValues: ({ id, label, roles }) => [String(id), label, ...roles],
      matchesFilters: (row, filters) =>
        (!filters.status || row.status === filters.status) &&
        (!filters.classification || row.classification === filters.classification),
      compare: (left, right, field) =>
        field === "id" ? left.id - right.id : left[field].localeCompare(right[field]),
      compareTies: (left, right) => left.id - right.id,
    },
  );
  return repository.findMany(query);
}
