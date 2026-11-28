import type { GridFilters, GridPage, GridRequest } from "@/types/data-grid";

export interface IReadRepository<TEntity, TId, TQuery extends GridRequest<string, GridFilters>> {
  findById(id: TId): Promise<TEntity | null>;
  findMany(query: TQuery): Promise<GridPage<TEntity>>;
}

export interface IUpdateRepository<TEntity, TId, TUpdate> {
  update(id: TId, input: TUpdate): Promise<TEntity>;
}

export interface IWriteRepository<TEntity, TId, TCreate, TUpdate> extends IUpdateRepository<
  TEntity,
  TId,
  TUpdate
> {
  create(input: TCreate): Promise<TEntity>;
}

export interface IRepository<
  TEntity,
  TId,
  TQuery extends GridRequest<string, GridFilters>,
  TCreate,
  TUpdate,
>
  extends IReadRepository<TEntity, TId, TQuery>, IWriteRepository<TEntity, TId, TCreate, TUpdate> {}
