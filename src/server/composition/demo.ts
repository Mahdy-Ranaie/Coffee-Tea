import "server-only";

import type { IDemoItemService } from "@/application/interfaces/demo-item-service";
import { DemoItemService } from "@/application/services/demo-item-service";
import { DemoCookieSnapshotStore } from "@/infrastructure/persistence/repositories/in-memory/demo-cookie-store";
import type { DemoItemSnapshot } from "@/infrastructure/persistence/repositories/in-memory/demo-fixtures";
import {
  createDemoItemTransactionRepository,
  InMemoryDemoItemReadRepository,
} from "@/infrastructure/persistence/repositories/specialized/in-memory-demo-item-repository";
import {
  InMemoryUnitOfWork,
  type InMemorySnapshotStore,
} from "@/infrastructure/persistence/unit-of-work/in-memory-unit-of-work";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Binds demo reads and transactional writes to the same request cookie store. */
export function createDemoItemService(
  store: InMemorySnapshotStore<DemoItemSnapshot> = new DemoCookieSnapshotStore(),
): IDemoItemService {
  return new DemoItemService(
    new InMemoryDemoItemReadRepository(() => store.read()),
    new InMemoryUnitOfWork(store, (draft) => ({
      items: createDemoItemTransactionRepository(draft),
    })),
  );
}
