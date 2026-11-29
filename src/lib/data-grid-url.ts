import type { GridFilters, GridRequest } from "@/types/data-grid";

/** Serializes the grid request and prefixes present filter keys for HTTP transport. */
export function gridSearchParams<SortField extends string, Filters extends GridFilters>(
  request: GridRequest<SortField, Filters>,
) {
  const params = new URLSearchParams({
    page: String(request.page),
    pageSize: String(request.pageSize),
    search: request.search,
    sortBy: request.sortBy,
    sortOrder: request.sortOrder,
  });
  for (const [name, value] of Object.entries(request.filters)) {
    if (value !== undefined) params.set(`filter.${name}`, value);
  }
  return params;
}
