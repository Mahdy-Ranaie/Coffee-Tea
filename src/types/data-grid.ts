export const gridPageSizes = [10, 25, 50, 100] as const;
export const sortOrders = ["asc", "desc"] as const;

export type SortOrder = (typeof sortOrders)[number];
export type GridFilters = Record<string, string | undefined>;

export type GridRequest<SortField extends string, Filters extends GridFilters> = {
  page: number;
  pageSize: number;
  search: string;
  filters: Partial<Filters>;
  sortBy: SortField;
  sortOrder: SortOrder;
};

export type GridPage<Row> = {
  items: Row[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};
