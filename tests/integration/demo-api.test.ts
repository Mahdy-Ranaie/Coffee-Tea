import { describe, expect, it, vi } from "vitest";
import type { IDemoItemService } from "@/application/interfaces/demo-item-service";
import { demoGridResponse } from "@/app/api/v1/demo/items/response";
import type { DemoItem } from "@/domain/entities/demo-item";
import { createDemoItemSnapshot } from "@/infrastructure/persistence/repositories/in-memory/demo-fixtures";
import { createDemoItemService } from "@/server/composition/demo";
import type { ApiResult } from "@/types/api";
import type { GridPage } from "@/types/data-grid";

function request(query = "") {
  return new Request("https://example.test/api/v1/demo/items?" + query);
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
async function list(query?: string, label?: string) {
  const service = createDemoItemService({
    read: async () => createDemoItemSnapshot(label),
    commit: async () => {
      throw new Error("A grid request must not write.");
    },
  });
  const response = await demoGridResponse(request(query), service);
  const body: ApiResult<GridPage<DemoItem>> = await response.json();
  expect(response.status).toBe(200);
  expect(body.ok).toBe(true);
  if (!body.ok) throw new Error(body.error.code);
  return body.data;
}

describe("v1 demo grid", () => {
  it("searches server-side across code and name and ignores surrounding whitespace and case", async () => {
    expect((await list("search=%20pf-003%20")).items.map((item) => item.id)).toEqual([3]);
    const result = await list("search=ESPRESSO");
    expect(result.total).toBe(21);
    expect(result.items).toHaveLength(10);
    expect(result.items.every((item) => item.name === "Espresso")).toBe(true);
  });

  it("applies multiple filters and search before count and pagination", async () => {
    const result = await list(
      "search=darjeeling&filter.category=tea&filter.status=available&page=2",
    );
    expect(result).toMatchObject({ total: 21, page: 2, pageSize: 10, totalPages: 3 });
    expect(result.items.map((item) => item.id)).toEqual([
      62, 68, 74, 80, 86, 92, 98, 104, 110, 116,
    ]);
    expect(
      result.items.every((item) => item.category === "tea" && item.status === "available"),
    ).toBe(true);
  });

  it.each(["asc", "desc"])(
    "sorts %s and breaks name ties by ID across page boundaries",
    async (direction) => {
      const first = await list("sortBy=name&sortOrder=" + direction);
      const second = await list("sortBy=name&page=2&sortOrder=" + direction);
      const sequence = [...first.items, ...second.items];
      expect(
        sequence.every((item) => item.name === (direction === "asc" ? "Darjeeling" : "Sencha")),
      ).toBe(true);
      expect(sequence.map((item) => item.id)).toEqual(
        Array.from({ length: 20 }, (_, index) => (direction === "asc" ? 2 : 6) + index * 6),
      );
    },
  );

  it("returns partial, beyond-end and empty pages with truthful counts", async () => {
    expect(await list("pageSize=100&page=2")).toMatchObject({
      page: 2,
      pageSize: 100,
      totalPages: 2,
      total: 124,
      items: Array.from({ length: 24 }, (_, index) => expect.objectContaining({ id: 101 + index })),
    });
    expect(await list("pageSize=100&page=3")).toMatchObject({
      page: 3,
      totalPages: 2,
      total: 124,
      items: [],
    });
    expect(await list("search=missing")).toMatchObject({
      page: 1,
      totalPages: 0,
      total: 0,
      items: [],
    });
  });

  it.each([10, 25, 50, 100])("supports the configured page size %s", async (pageSize) => {
    expect((await list("pageSize=" + pageSize)).items).toHaveLength(pageSize);
  });

  it.each([
    "page=0",
    "page=-1",
    "page=2.5",
    "page=1000001",
    "pageSize=11",
    "pageSize=101",
    "pageSize=1e2",
    "pageSize=050",
    "sortBy=cost",
    "sortOrder=up",
    "filter.category=unknown",
    "filter.status=unknown",
    "filter.private=true",
    "page=1&page=2",
    "constructor=x",
    "search=" + "a".repeat(101),
  ])(
    "rejects malformed or unsupported parameters %s before reading session data",
    async (query) => {
      const findMany = vi.fn<IDemoItemService["list"]>();
      const response = await demoGridResponse(request(query), { list: findMany });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
      expect(findMany).not.toHaveBeenCalled();
    },
  );

  it("returns a generic response if the server cannot read the session", async () => {
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await demoGridResponse(request(), {
        async list() {
          throw new Error("private details");
        },
      });
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ ok: false, error: { code: "INTERNAL_ERROR" } });
    } finally {
      logger.mockRestore();
    }
  });

  it("uses the browser's synthetic label in search without changing other requests", async () => {
    expect(await list("search=Special", "Special Blend")).toMatchObject({
      total: 1,
      items: [{ id: 1, name: "Special Blend" }],
    });
    expect(await list("search=Special")).toMatchObject({ total: 0, items: [] });
  });

  it("commits a validated label through a substituted snapshot store", async () => {
    let committed = createDemoItemSnapshot();
    const store = {
      read: async () => committed,
      commit: vi.fn(async (snapshot: typeof committed) => {
        committed = snapshot;
      }),
    };
    await expect(
      createDemoItemService(store).updateSampleLabel({ label: "Verified Blend" }),
    ).resolves.toEqual({ ok: true, data: { label: "Verified Blend" } });

    const response = await demoGridResponse(
      request("search=Verified"),
      createDemoItemService(store),
    );
    expect(await response.json()).toMatchObject({
      ok: true,
      data: { total: 1, items: [{ id: 1, name: "Verified Blend" }] },
    });
    expect(store.commit).toHaveBeenCalledTimes(1);
    expect((await list("search=Verified")).total).toBe(0);
  });
});
