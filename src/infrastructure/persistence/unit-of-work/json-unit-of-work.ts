import "server-only";

import type { IOrderTransactionRepository } from "@/application/interfaces/order-repository";
import type { IUnitOfWork } from "@/application/interfaces/unit-of-work";
import { OrderError } from "@/domain/errors/order-error";
import type { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";

const publicationAttempts = 4;

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Coordinates optimistic, all-or-nothing publications of the order JSON collections. */
export class JsonUnitOfWork implements IUnitOfWork<IOrderTransactionRepository> {
  constructor(private readonly store: JsonOrderStore) {}

  /**
   * Returns the committed callback result after an atomic publication. Each retry starts from the latest published snapshot. Callback rejection produces no publication.
   * @throws OrderError with CONFLICT if the publication retry budget is exhausted.
   */
  async execute<T>(
    operation: (repositories: IOrderTransactionRepository) => Promise<T>,
  ): Promise<T> {
    const catalog = await this.store.readCatalog();
    for (let attempt = 0; attempt < publicationAttempts; attempt++) {
      const { version, state } = await this.store.readState();
      const result = await operation({
        catalog,
        state,
        findOrder: (id) => state.orders.find((order) => order.id === id),
      });
      if (await this.store.publish(version, state)) return result;
    }
    throw new OrderError("CONFLICT");
  }
}
