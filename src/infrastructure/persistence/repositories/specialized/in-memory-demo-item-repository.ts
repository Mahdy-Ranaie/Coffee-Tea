import "server-only";

import { demoSample, type DemoQuery } from "@/application/dto/demo";
import type {
  IDemoItemReadRepository,
  IDemoItemTransactionRepository,
} from "@/application/interfaces/demo-item-repository";
import type { DemoItem } from "@/domain/entities/demo-item";
import { DemoItemNotFoundError } from "@/domain/errors/demo-item-not-found";
import { InMemoryReadRepository } from "@/infrastructure/persistence/repositories/generic/in-memory-read-repository";
import type { DemoItemSnapshot } from "@/infrastructure/persistence/repositories/in-memory/demo-fixtures";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function findByCode(rows: ReadonlyMap<number, DemoItem>, code: string) {
  for (const item of rows.values()) {
    if (item.code === code) return item;
  }
  return null;
}

/** Configures demo catalog search, category and status filters over the shared in-memory reader. */
export class InMemoryDemoItemReadRepository implements IDemoItemReadRepository {
  private readonly reader: InMemoryReadRepository<DemoItem, number, DemoQuery>;

  constructor(private readonly readRows: () => Promise<ReadonlyMap<number, DemoItem>>) {
    this.reader = new InMemoryReadRepository<DemoItem, number, DemoQuery>(readRows, {
      searchValues: (item) => [item.name, item.code],
      matchesFilters: ({ category, status }, filters) =>
        (!filters.category || filters.category === category) &&
        (!filters.status || filters.status === status),
      compare: (first, second, field) =>
        collator.compare(String(first[field]), String(second[field])),
      compareTies: (first, second) => first.id - second.id,
    });
  }

  /** {@inheritDoc application/interfaces/repository!IReadRepository#findById} */
  findById(id: number) {
    return this.reader.findById(id);
  }

  /** {@inheritDoc application/interfaces/repository!IReadRepository#findMany} */
  findMany(query: DemoQuery) {
    return this.reader.findMany(query);
  }

  /** {@inheritDoc application/interfaces/demo-item-repository!IDemoItemReadRepository#findByCode} */
  async findByCode(code: string) {
    return findByCode(await this.readRows(), code);
  }
}

/** Binds demo reads and the sample-label update to the draft snapshot of a single transaction. */
export function createDemoItemTransactionRepository(
  draft: DemoItemSnapshot,
): IDemoItemTransactionRepository {
  return {
    async findByCode(code) {
      return findByCode(draft, code);
    },
    async update(id, { label }) {
      const item = draft.get(id);
      if (id !== demoSample.id || item?.code !== demoSample.code) throw new DemoItemNotFoundError();
      const updated = Object.freeze({ ...item, name: label });
      draft.set(id, updated);
      return updated;
    },
  };
}
