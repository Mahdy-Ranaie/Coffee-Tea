import { describe, expect, it } from "vitest";
import { demoSample } from "@/application/dto/demo";
import { DemoItemNotFoundError } from "@/domain/errors/demo-item-not-found";
import { InMemoryReadRepository } from "@/infrastructure/persistence/repositories/generic/in-memory-read-repository";
import { createDemoItemSnapshot } from "@/infrastructure/persistence/repositories/in-memory/demo-fixtures";
import {
  createDemoItemTransactionRepository,
  InMemoryDemoItemReadRepository,
} from "@/infrastructure/persistence/repositories/specialized/in-memory-demo-item-repository";
import type { GridRequest } from "@/types/data-grid";

type Row = { id: string; name: string; group: "A" | "B" };
type Query = GridRequest<"name", { group: Row["group"] }>;

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
describe("generic in-memory read repository", () => {
  const records = new Map<string, Row>([
    ["b", { id: "b", name: "Café", group: "A" }],
    ["a", { id: "a", name: "Café", group: "A" }],
    ["c", { id: "c", name: "Café", group: "B" }],
    ["d", { id: "d", name: "Tea", group: "A" }],
  ]);

  const repository = new InMemoryReadRepository<Row, string, Query>(async () => records, {
    searchValues: (row) => [row.name],
    matchesFilters: (row, filters) => !filters.group || row.group === filters.group,
    compare: (first, second) => first.name.localeCompare(second.name),
    compareTies: (first, second) => first.id.localeCompare(second.id),
  });

  it("finds by a typed ID and returns null for a missing row", async () => {
    await expect(repository.findById("d")).resolves.toEqual(records.get("d"));
    await expect(repository.findById("missing")).resolves.toBeNull();
  });

  it("applies the query policy before count and stable pagination without reordering the source", async () => {
    const query: Query = {
      page: 2,
      pageSize: 1,
      search: "CAFE\u0301",
      filters: { group: "A" },
      sortBy: "name",
      sortOrder: "desc",
    };
    await expect(repository.findMany(query)).resolves.toEqual({
      items: [records.get("b")],
      total: 2,
      page: 2,
      pageSize: 1,
      totalPages: 2,
    });
    expect([...records.keys()]).toEqual(["b", "a", "c", "d"]);
  });
});

describe("specialized demo item repository", () => {
  it("looks up an exact code and reports missing codes", async () => {
    const repository = new InMemoryDemoItemReadRepository(async () => createDemoItemSnapshot());
    await expect(repository.findByCode(demoSample.code)).resolves.toEqual(
      await repository.findById(demoSample.id),
    );
    await expect(repository.findByCode("PF-999")).resolves.toBeNull();
  });

  it("reads a scoped update from its own draft and keeps other snapshots independent", async () => {
    const draft = createDemoItemSnapshot();
    const writer = createDemoItemTransactionRepository(draft);
    const updated = await writer.update(demoSample.id, { label: "Draft name" });
    await expect(writer.findByCode(demoSample.code)).resolves.toEqual(updated);
    expect(createDemoItemSnapshot().get(demoSample.id)?.name).toBe("House Blend");
    await expect(
      createDemoItemTransactionRepository(new Map()).update(demoSample.id, { label: "Lost row" }),
    ).rejects.toBeInstanceOf(DemoItemNotFoundError);
  });
});
