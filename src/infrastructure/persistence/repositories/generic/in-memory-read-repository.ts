import "server-only";

import type { IReadRepository } from "@/application/interfaces/repository";
import type { GridFilters, GridRequest } from "@/types/data-grid";

/** Supplies module-specific search fields, filters and deterministic sorting to the shared reader. */
export type ListPolicy<TEntity, TQuery extends GridRequest<string, GridFilters>> = {
  /** Returns the permitted searchable text fields for a row. */
  searchValues(entity: TEntity): readonly string[];
  /** Checks whether the row matches every applicable filter. */
  matchesFilters(entity: TEntity, filters: TQuery["filters"]): boolean;
  /** Compares two rows by the requested allowlisted sort field. */
  compare(first: TEntity, second: TEntity, sortBy: TQuery["sortBy"]): number;
  /** Provides the stable ordering for rows with identical sort values. */
  compareTies(first: TEntity, second: TEntity): number;
};

function normalizeSearch(value: string) {
  return value.normalize("NFC").toLowerCase();
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Applies the module's filtering and normalized text search over a committed in-memory snapshot. */
export class InMemoryReadRepository<
  TEntity,
  TId,
  TQuery extends GridRequest<string, GridFilters>,
> implements IReadRepository<TEntity, TId, TQuery> {
  constructor(
    private readonly readRows: () => Promise<ReadonlyMap<TId, TEntity>>,
    private readonly policy: ListPolicy<TEntity, TQuery>,
  ) {}

  /** {@inheritDoc application/interfaces/repository!IReadRepository#findById} */
  async findById(id: TId) {
    return (await this.readRows()).get(id) ?? null;
  }

  /**
   * Applies the validated grid query, then uses deterministic tie-breaking before slicing the result.
   */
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
