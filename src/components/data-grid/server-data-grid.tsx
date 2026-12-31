/**
 * Provides shared server-driven data grid.
 * @module data-grid
 */

"use client";

import { useQuery, type QueryKey } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { RowActionMenu, type GridRowAction } from "./row-action-menu";
import { gridSearch, gridSearchMaxLength } from "@/application/validation/grid-query";
import {
  gridPageSizes,
  type GridFilters,
  type GridPage,
  type GridRequest,
  type SortOrder,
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
  | "page"
  | "actions",
  string
>;

/** Validates a search and resets the page only when the normalized term changes. */
function applySearch<SortField extends string, Filters extends GridFilters>(
  request: GridRequest<SortField, Filters>,
  input: string,
) {
  const result = gridSearch.safeParse(input);
  if (!result.success || request.search === result.data) return request;
  return { ...request, search: result.data, page: 1 };
}

/** Binds a bounded server query to table rendering or an alternate view of the same results. */
type GridProps<Row, SortField extends string, Filters extends GridFilters> = {
  label: string;
  labels: GridLabels;
  locale: string;
  columns: readonly Column<Row, SortField>[];
  filters: readonly Filter<Filters>[];
  rowKey: (row: Row) => string | number;
  /** Receives only actions already permitted by the feature for this row. */
  rowActions?: (row: Row) => readonly GridRowAction[];
  /** Identifies the row in its action trigger's accessible name. Defaults to the grid row key. */
  rowActionSubject?: (row: Row) => string;
  queryKey: QueryKey;
  initialRequest: GridRequest<SortField, Filters>;
  pageSizes?: readonly number[];
  fetchPage: (
    request: GridRequest<SortField, Filters>,
    signal: AbortSignal,
  ) => Promise<GridPage<Row>>;
  renderRows?: (rows: readonly Row[]) => ReactNode;
  searchDelay?: number;
  /** Enables stale-data refresh on focus for a grid with an explicit freshness requirement. */
  refetchOnWindowFocus?: boolean;
  cellClassName?: string;
  sorting?: {
    fieldLabel: string;
    directionLabel: string;
    ascending: string;
    descending: string;
    fields: readonly { value: SortField; label: string }[];
    onChange: (field: SortField, direction: SortOrder) => void;
  };
};

/**
 * Runs one bounded query and renders either the accessible table or a supplied view of the same page.
 * @serviceId server-data-grid
 */
export function ServerDataGrid<Row, SortField extends string, Filters extends GridFilters>({
  label,
  labels,
  locale,
  columns,
  filters,
  rowKey,
  rowActions,
  rowActionSubject,
  queryKey,
  initialRequest,
  pageSizes = gridPageSizes,
  fetchPage,
  renderRows,
  searchDelay,
  refetchOnWindowFocus = false,
  cellClassName = "px-4 py-3",
  sorting,
}: GridProps<Row, SortField, Filters>) {
  const [request, setRequest] = useState(initialRequest);
  const [searchText, setSearchText] = useState(initialRequest.search);
  const query = useQuery({
    queryKey: [...queryKey, request],
    queryFn: ({ signal }) => fetchPage(request, signal),
    staleTime: 15_000,
    refetchOnWindowFocus,
    retry: false,
  });
  const data = query.data;
  const format = new Intl.NumberFormat(locale);
  const lastPage = Math.max(1, data?.totalPages ?? 1);

  useEffect(() => {
    if (searchDelay === undefined) return;
    const timer = window.setTimeout(() => {
      setRequest((current) => applySearch(current, searchText));
    }, searchDelay);
    return () => window.clearTimeout(timer);
  }, [searchDelay, searchText]);

  /** Applies the current search immediately and resets pagination only when the search changes. */
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRequest((current) => applySearch(current, searchText));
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

  /** Applies a server sort and persists it when a caller provides a preference handler. */
  function changeSort(
    sortBy: SortField,
    sortOrder: SortOrder = request.sortBy === sortBy && request.sortOrder === "asc"
      ? "desc"
      : "asc",
  ) {
    setRequest((current) => ({
      ...current,
      page: 1,
      sortBy,
      sortOrder,
    }));
    sorting?.onChange(sortBy, sortOrder);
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
        {sorting && (
          <>
            <label className="grid gap-1 text-sm font-medium">
              {sorting.fieldLabel}
              <select
                className="control"
                value={request.sortBy}
                onChange={(event) => {
                  const field = sorting.fields.find(({ value }) => value === event.target.value);
                  if (field) changeSort(field.value, request.sortOrder);
                }}
              >
                {sorting.fields.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {sorting.directionLabel}
              <select
                className="control"
                value={request.sortOrder}
                onChange={(event) => {
                  changeSort(request.sortBy, event.target.value === "desc" ? "desc" : "asc");
                }}
              >
                <option value="asc">{sorting.ascending}</option>
                <option value="desc">{sorting.descending}</option>
              </select>
            </label>
          </>
        )}
        <Button variant="recover" disabled={query.isFetching} onClick={() => void query.refetch()}>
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
        {renderRows ? (
          query.isPending || query.isError || !data?.items.length ? (
            <p
              role={query.isError ? "alert" : "status"}
              className="p-6 text-center text-muted-foreground"
            >
              {query.isPending ? labels.loading : query.isError ? labels.error : labels.empty}
            </p>
          ) : (
            renderRows(data.items)
          )
        ) : (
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
                {rowActions && (
                  <th scope="col" className="w-16 px-4 py-2">
                    {labels.actions}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {query.isPending || query.isError || !data?.items.length ? (
                <tr>
                  <td
                    colSpan={columns.length + Number(!!rowActions)}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    <p role={query.isError ? "alert" : "status"}>
                      {query.isPending
                        ? labels.loading
                        : query.isError
                          ? labels.error
                          : labels.empty}
                    </p>
                  </td>
                </tr>
              ) : (
                data.items.map((row) => (
                  <tr key={rowKey(row)} className="border-t border-border/50">
                    {columns.map((column) => (
                      <td key={column.key} className={cellClassName}>
                        {column.cell(row)}
                      </td>
                    ))}
                    {rowActions && (
                      <td className={cellClassName}>
                        <RowActionMenu
                          label={`${labels.actions} · ${rowActionSubject?.(row) ?? rowKey(row)}`}
                          actions={rowActions(row)}
                        />
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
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
