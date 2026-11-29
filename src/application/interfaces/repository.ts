import type { GridFilters, GridPage, GridRequest } from "@/types/data-grid";

/**
 * Read contract for one entity type and its allowlisted grid query.
 * @typeParam TEntity - Entity returned by this repository.
 * @typeParam TId - Stable identifier accepted by lookup.
 * @typeParam TQuery - Validated grid sort and filter shape.
 */
export interface IReadRepository<TEntity, TId, TQuery extends GridRequest<string, GridFilters>> {
  /** Looks up an entity by ID and returns null when it is absent. */
  findById(id: TId): Promise<TEntity | null>;
  /** Applies the validated grid query and returns the page and total matching count. */
  findMany(query: TQuery): Promise<GridPage<TEntity>>;
}

/** Updates existing records with a separate write input. */
export interface IUpdateRepository<TEntity, TId, TUpdate> {
  /** Applies a validated update to the identified record and returns the result. */
  update(id: TId, input: TUpdate): Promise<TEntity>;
}

/** Extends update support with explicit record creation. */
export interface IWriteRepository<TEntity, TId, TCreate, TUpdate> extends IUpdateRepository<
  TEntity,
  TId,
  TUpdate
> {
  /** Creates a record from validated input and returns the persisted result. */
  create(input: TCreate): Promise<TEntity>;
}

/** Combines grid reads, lookup and writes where the application exposes both. */
export interface IRepository<
  TEntity,
  TId,
  TQuery extends GridRequest<string, GridFilters>,
  TCreate,
  TUpdate,
>
  extends IReadRepository<TEntity, TId, TQuery>, IWriteRepository<TEntity, TId, TCreate, TUpdate> {}
