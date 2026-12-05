import type { AccountAdminRow, AccountQuery } from "@/application/dto/provisioning";
import { pageProjectedRows } from "../generic/in-memory-read-repository";

/** Applies bounded grid search, filters, counts and stable ordering to an already authorized directory. */
export function provisioningGrid(rows: readonly AccountAdminRow[], query: AccountQuery) {
  return Promise.resolve(
    pageProjectedRows<AccountAdminRow, AccountQuery>(rows, query, {
      searchValues: ({ id, label, roles }) => [String(id), label, ...roles],
      matchesFilters: (row, filters) =>
        (!filters.status || row.status === filters.status) &&
        (!filters.classification || row.classification === filters.classification),
      compare: (left, right, field) =>
        field === "id" ? left.id - right.id : left[field].localeCompare(right[field]),
      compareTies: (left, right) => left.id - right.id,
    }),
  );
}
