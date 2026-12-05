import "server-only";

import { Prisma } from "@prisma/client";
import type { OrderCatalog, OrderState } from "@/application/interfaces/order-repository";
import { deductFifo } from "@/application/services/order-stock";
import type { OrderLineSnapshot } from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";
import { quantityScale } from "@/domain/services/order-arithmetic";

/** Approved and locked order context from the caller-owned serializable transaction. */
export interface OrderAllocationContext {
  orderId: number;
  sellerId: number;
  items: readonly Pick<OrderLineSnapshot, "variantId" | "sku" | "baseQuantityMilli">[];
  occurredAt: Date;
}

/** Runtime transaction methods needed for versioned balances and append-only movements. */
export interface OrderAllocationTransaction {
  allocation: Pick<Prisma.TransactionClient["allocation"], "findMany" | "updateMany">;
  movement: Pick<Prisma.TransactionClient["movement"], "createMany">;
}

/**
 * Persists existing FIFO deductions and append-only movements on the same
 * transaction as the order transition and audit. The caller must hold the
 * authorization gate and order lock before invoking this operation.
 * Shortages and stale allocation versions throw so the caller rolls back.
 */
export async function persistOrderAllocations(
  transaction: OrderAllocationTransaction,
  catalog: OrderCatalog,
  context: OrderAllocationContext,
): Promise<void> {
  const { orderId, sellerId, items, occurredAt } = context;
  const rows = await transaction.allocation.findMany({
    where: { sellerId, batchRef: { variantId: { in: items.map(({ variantId }) => variantId) } } },
    orderBy: { id: "asc" },
  });
  const original = new Map(rows.map((row) => [row.id, row]));
  const state: Pick<OrderState, "allocations" | "movements"> = {
    allocations: rows.map(({ id, batchId, remaining }) => {
      const milli = remaining.times(String(quantityScale));
      if (milli.isNegative() || !milli.isInteger()) {
        throw new Error("Seller allocation exceeds the order quantity precision.");
      }
      return { id, batchId, sellerId, remainingMilli: milli.toFixed(0) };
    }),
    movements: [],
  };
  deductFifo(catalog, state, sellerId, String(orderId), items, occurredAt.toISOString());
  for (const { id, remainingMilli } of state.allocations) {
    const prior = original.get(id);
    if (!prior || prior.remaining.times(String(quantityScale)).equals(remainingMilli)) continue;
    const remaining = new Prisma.Decimal(remainingMilli).div(String(quantityScale));
    const changed = await transaction.allocation.updateMany({
      where: { id, sellerId, version: prior.version },
      data: { remaining, version: { increment: 1n } },
    });
    if (changed.count !== 1) throw new OrderError("CONFLICT");
  }
  if (state.movements.length) {
    await transaction.movement.createMany({
      data: state.movements.map(
        ({ variantId, allocationId, batchId, quantityMilli, costPerBaseUnit, cost }) => ({
          orderId,
          sellerId,
          variantId,
          allocationId,
          batchId,
          quantity: new Prisma.Decimal(quantityMilli).div(String(quantityScale)),
          unitCost: BigInt(costPerBaseUnit),
          cost: BigInt(cost),
          occurredAt,
        }),
      ),
    });
  }
}
