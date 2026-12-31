import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { getMessages } from "@/lib/messages";
import type { GridRequest } from "@/types/data-grid";

const { observe } = vi.hoisted(() => ({ observe: vi.fn() }));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQuery: observe,
}));

const request: GridRequest<"id", { status: string }> = {
  page: 2,
  pageSize: 10,
  search: "sample",
  sortBy: "id",
  sortOrder: "desc",
  filters: { status: "active" },
};

/** Captures the options given by the actual grid to TanStack Query. */
function renderGrid(refetchOnWindowFocus?: boolean) {
  observe.mockClear();
  observe.mockReturnValue({ data: { items: [], totalPages: 3, total: 25 }, isFetching: false });
  const fetchPage = vi.fn();
  const labels = getMessages("en").grid;
  const markup = renderToStaticMarkup(
    createElement(ServerDataGrid<never, "id", { status: string }>, {
      label: "Example grid",
      labels: { ...labels, searchSubmit: labels.search },
      locale: "en",
      columns: [],
      filters: [],
      rowKey: () => 1,
      queryKey: ["example-grid"],
      initialRequest: request,
      fetchPage,
      refetchOnWindowFocus,
    }),
  );
  const [options] = observe.mock.lastCall!;
  return { options, fetchPage, markup };
}

describe("shared grid refresh policy", () => {
  it("PERF-GRID-01 leaves the interval disabled", () => {
    const { options } = renderGrid();
    expect(new QueryClient().defaultQueryOptions(options).refetchInterval).toBeUndefined();
  });

  it("PERF-GRID-02 suppresses stale focus refetch by default and allows an explicit opt-in", () => {
    for (const optIn of [undefined, true]) {
      const { options } = renderGrid(optIn);
      const client = new QueryClient();
      client.setQueryData(options.queryKey, { items: [] }, { updatedAt: Date.now() - 16_000 });
      expect(new QueryObserver(client, options).shouldFetchOnWindowFocus()).toBe(optIn === true);
      client.clear();
    }
  });

  it("PERF-GRID-03 renders Refresh and keeps search, filter, sort and page in the query key", () => {
    const { markup, options } = renderGrid();
    expect(markup).toContain(">Refresh</button>");
    expect(options.queryKey).toEqual(["example-grid", request]);
  });

  it("PERF-GRID-05 revalidates stale data on remount and reconnect within the existing policy", async () => {
    const { options, fetchPage } = renderGrid();
    const data = { items: [] };
    fetchPage.mockResolvedValue(data);
    const client = new QueryClient();
    expect(options.staleTime).toBe(15_000);
    expect(options.retry).toBe(false);
    const observer = new QueryObserver(client, options);
    client.setQueryData(options.queryKey, data);
    expect(observer.shouldFetchOnReconnect()).toBe(false);
    const unsubscribe = observer.subscribe(() => {});
    expect(fetchPage).not.toHaveBeenCalled();
    unsubscribe();
    client.setQueryData(options.queryKey, data, { updatedAt: Date.now() - 16_000 });
    expect(observer.shouldFetchOnReconnect()).toBe(true);
    const unmount = observer.subscribe(() => {});
    await client.getQueryCache().find({ queryKey: options.queryKey })?.promise;
    expect(fetchPage).toHaveBeenCalledTimes(1);
    unmount();
    client.clear();
  });

  it("PERF-GRID-06 passes the original request and abort signal to the fetcher", () => {
    const { options, fetchPage } = renderGrid();
    const controller = new AbortController();
    options.queryFn({ signal: controller.signal });
    controller.abort();
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(request, controller.signal);
    expect(fetchPage.mock.calls[0][1].aborted).toBe(true);
  });
});
