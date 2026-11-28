"use client";

import { useQuery, type QueryKey } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { gridSearch, gridSearchMaxLength } from "@/application/validation/grid-query";
import {
  gridPageSizes,
  type GridFilters,
  type GridPage,
  type GridRequest,
} from "@/types/data-grid";

type Column<Row, SortField> = {
  key: string;
  header: string;
  sortBy?: SortField;
  cell: (row: Row) => ReactNode;
};

type Filter<Filters extends GridFilters> = {
  [Field in keyof Filters & string]-?: {
    field: Field;
    label: string;
  } & (
    | { options: readonly { value: NonNullable<Filters[Field]>; label: string }[] }
    | { input: { placeholder?: string; maxLength?: number } }
  );
}[keyof Filters & string];

type GridLabels = Record<
  | "search"
  | "searchSubmit"
  | "any"
  | "pageSize"
  | "previous"
  | "next"
  | "refresh"
  | "loading"
  | "empty"
  | "error"
  | "total"
  | "page",
  string
>;

type GridProps<Row, SortField extends string, Filters extends GridFilters> = {
  label: string;
  labels: GridLabels;
  locale: string;
  columns: readonly Column<Row, SortField>[];
  filters: readonly Filter<Filters>[];
  rowKey: (row: Row) => string | number;
  queryKey: QueryKey;
  initialRequest: GridRequest<SortField, Filters>;
  refetchInterval?: number;
  pageSizes?: readonly number[];
  fetchPage: (
    request: GridRequest<SortField, Filters>,
    signal: AbortSignal,
  ) => Promise<GridPage<Row>>;
};

export function ServerDataGrid<Row, SortField extends string, Filters extends GridFilters>({
  label,
  labels,
  locale,
  columns,
  filters,
  rowKey,
  queryKey,
  initialRequest,
  refetchInterval,
  pageSizes = gridPageSizes,
  fetchPage,
}: GridProps<Row, SortField, Filters>) {
  const [request, setRequest] = useState(initialRequest);
  const [searchText, setSearchText] = useState(initialRequest.search);
  const query = useQuery({
    queryKey: [...queryKey, request],
    queryFn: ({ signal }) => fetchPage(request, signal),
    staleTime: 15_000,
    refetchInterval,
    retry: false,
  });
  const data = query.data;
  const format = new Intl.NumberFormat(locale);
  const lastPage = Math.max(1, data?.totalPages ?? 1);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = gridSearch.safeParse(searchText);
    if (parsed.success) setRequest((current) => ({ ...current, search: parsed.data, page: 1 }));
  }

  function changePage(page: number) {
    setRequest((current) => ({ ...current, page }));
  }

  function changeFilter(field: keyof Filters & string, value: string | undefined) {
    setRequest((current) =>
      current.filters[field] === value
        ? current
        : {
            ...current,
            filters: { ...current.filters, [field]: value },
            page: 1,
          },
    );
  }

  function changeSort(sortBy: SortField) {
    setRequest((current) => ({
      ...current,
      page: 1,
      sortBy,
      sortOrder: current.sortBy === sortBy && current.sortOrder === "asc" ? "desc" : "asc",
    }));
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <form onSubmit={search} className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
          <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
            {labels.search}
            <input
              type="search"
              className="control w-full"
              value={searchText}
              maxLength={gridSearchMaxLength}
              onChange={(event) => setSearchText(event.target.value)}
            />
          </label>
          <Button type="submit">{labels.searchSubmit}</Button>
        </form>
        {filters.map((filter) => (
          <label key={filter.field} className="grid gap-1 text-sm font-medium">
            {filter.label}
            {"input" in filter ? (
              <input
                className="control w-36"
                defaultValue={request.filters[filter.field] ?? ""}
                placeholder={filter.input.placeholder}
                maxLength={filter.input.maxLength}
                onBlur={(event) =>
                  changeFilter(filter.field, event.currentTarget.value.trim() || undefined)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
              />
            ) : (
              <select
                className="control"
                value={request.filters[filter.field] ?? ""}
                onChange={(event) => {
                  const selected = filter.options.find(
                    (option) => option.value === event.target.value,
                  );
                  changeFilter(filter.field, selected?.value);
                }}
              >
                <option value="">{labels.any}</option>
                {filter.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </label>
        ))}
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>
          {labels.refresh}
        </Button>
      </div>
      <div
        role="region"
        aria-label={label}
        aria-busy={query.isFetching}
        tabIndex={0}
        className="overflow-x-auto rounded-lg border border-border bg-card"
      >
        <table className="w-full min-w-[36rem] text-start text-sm">
          <caption className="sr-only">{label}</caption>
          <thead className="bg-muted">
            <tr>
              {columns.map((column) => {
                const sortBy = column.sortBy;
                const sorted = sortBy !== undefined && request.sortBy === sortBy;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={
                      sorted
                        ? request.sortOrder === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className="px-4 py-2 text-start font-semibold"
                  >
                    {sortBy === undefined ? (
                      column.header
                    ) : (
                      <button
                        type="button"
                        className="min-h-9 rounded-sm text-start hover:underline"
                        onClick={() => changeSort(sortBy)}
                      >
                        {column.header}
                        {sorted && (
                          <span aria-hidden="true" className="ms-1">
                            {request.sortOrder === "asc" ? "↑" : "↓"}
                          </span>
                        )}
                      </button>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {query.isPending || query.isError || !data?.items.length ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  <p role={query.isError ? "alert" : "status"}>
                    {query.isPending ? labels.loading : query.isError ? labels.error : labels.empty}
                  </p>
                </td>
              </tr>
            ) : (
              data.items.map((row) => (
                <tr key={rowKey(row)} className="border-t border-border/50">
                  {columns.map((column) => (
                    <td key={column.key} className="px-4 py-3">
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p aria-live="polite">
          {data && !query.isError
            ? labels.total.replace("{total}", format.format(data.total))
            : null}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2">
            {labels.pageSize}
            <select
              className="control"
              value={request.pageSize}
              onChange={(event) =>
                setRequest((current) => ({
                  ...current,
                  page: 1,
                  pageSize: Number(event.target.value),
                }))
              }
            >
              {pageSizes.map((size) => (
                <option key={size} value={size}>
                  {format.format(size)}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            disabled={request.page <= 1}
            onClick={() => changePage(Math.min(request.page - 1, lastPage))}
          >
            {labels.previous}
          </Button>
          <p>
            {labels.page
              .replace("{page}", format.format(request.page))
              .replace("{totalPages}", format.format(lastPage))}
          </p>
          <Button
            variant="outline"
            disabled={!data || query.isError || request.page >= lastPage}
            onClick={() => changePage(request.page + 1)}
          >
            {labels.next}
          </Button>
        </div>
      </div>
    </div>
  );
}
