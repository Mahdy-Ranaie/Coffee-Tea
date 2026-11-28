import "server-only";

import type { IReadRepository } from "@/application/interfaces/repository";
import type { GridFilters, GridRequest } from "@/types/data-grid";

type ListPolicy<TEntity, TQuery extends GridRequest<string, GridFilters>> = {
  searchValues(entity: TEntity): readonly string[];
  matchesFilters(entity: TEntity, filters: TQuery["filters"]): boolean;
  compare(first: TEntity, second: TEntity, sortBy: TQuery["sortBy"]): number;
  compareTies(first: TEntity, second: TEntity): number;
};

function normalizeSearch(value: string) {
  return value.normalize("NFC").toLowerCase();
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export class InMemoryReadRepository<
  TEntity,
  TId,
  TQuery extends GridRequest<string, GridFilters>,
> implements IReadRepository<TEntity, TId, TQuery> {
  constructor(
    private readonly readRows: () => Promise<ReadonlyMap<TId, TEntity>>,
    private readonly policy: ListPolicy<TEntity, TQuery>,
  ) {}

  async findById(id: TId) {
    return (await this.readRows()).get(id) ?? null;
  }

  async findMany(query: TQuery) {
    const { page, pageSize, filters, sortBy, sortOrder } = query;
    const rows = await this.readRows();
    const search = normalizeSearch(query.search);
    const items = Array.from(rows.values())
      .filter(
        (row) =>
          !search ||
          this.policy.searchValues(row).some((value) => normalizeSearch(value).includes(search)),
      )
      .filter((row) => this.policy.matchesFilters(row, filters));

    const total = items.length;
    const direction = sortOrder === "asc" ? 1 : -1;
    items.sort(
      (first, second) =>
        direction * this.policy.compare(first, second, sortBy) ||
        this.policy.compareTies(first, second),
    );
    const offset = (page - 1) * pageSize;

    return {
      items: items.slice(offset, offset + pageSize),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }
}
