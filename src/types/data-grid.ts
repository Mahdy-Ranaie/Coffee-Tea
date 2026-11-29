export const gridPageSizes = [10, 25, 50, 100] as const;
export const sortOrders = ["asc", "desc"] as const;

/** Direction of the requested grid sort. */
export type SortOrder = (typeof sortOrders)[number];
/** Optional allowlisted filter values serialized by the shared grid. */
export type GridFilters = Record<string, string | undefined>;

/** Server query carrying the search text, sort, filters and bounded pagination. */
export type GridRequest<SortField extends string, Filters extends GridFilters> = {
  page: number;
  pageSize: number;
  search: string;
  filters: Partial<Filters>;
  sortBy: SortField;
  sortOrder: SortOrder;
};

/** Result slice and match count used by server-driven tables. */
export type GridPage<Row> = {
  items: Row[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};
