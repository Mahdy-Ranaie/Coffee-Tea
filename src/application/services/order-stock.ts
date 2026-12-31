import type { OrderStockShortage } from "@/application/dto/orders";
import type { OrderState, OrderCatalog } from "@/application/interfaces/order-repository";
import type { OrderLineSnapshot, SellerAllocation } from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";
import { quantityScale, roundAmount } from "@/domain/services/order-arithmetic";

/** Selects received, unexpired positive allocations for the seller and orders them by receipt time, batch ID and allocation ID. */
function eligibleAllocations(
  catalog: OrderCatalog,
  allocations: SellerAllocation[],
  sellerId: number,
  variantId: number,
  at: string,
) {
  const batches = new Map(
    catalog.batches
      .filter(
        (batch) =>
          batch.variantId === variantId &&
          batch.receivedAt <= at &&
          (!batch.expiresAt || batch.expiresAt > at),
      )
      .map((batch) => [batch.id, batch]),
  );
  return allocations
    .flatMap((allocation) => {
      const batch = batches.get(allocation.batchId);
      if (!batch || allocation.sellerId !== sellerId || BigInt(allocation.remainingMilli) <= 0n)
        return [];
      return [{ batch, allocation }];
    })
    .sort(
      (a, b) =>
        a.batch.receivedAt.localeCompare(b.batch.receivedAt) ||
        a.batch.id - b.batch.id ||
        a.allocation.id - b.allocation.id,
    );
}

/** Sums eligible allocation balances for a seller and variant in thousandths of the base unit. */
export function availableStock(
  catalog: OrderCatalog,
  allocations: SellerAllocation[],
  sellerId: number,
  variantId: number,
  at: string,
) {
  return eligibleAllocations(catalog, allocations, sellerId, variantId, at).reduce(
    (sum, row) => sum + BigInt(row.allocation.remainingMilli),
    0n,
  );
}

/** Aggregates all requested lines by SKU before comparing demand with eligible seller stock. */
export function orderShortages(
  catalog: OrderCatalog,
  allocations: SellerAllocation[],
  sellerId: number,
  items: readonly Pick<OrderLineSnapshot, "variantId" | "sku" | "baseQuantityMilli">[],
  at: string,
): OrderStockShortage[] {
  const required = new Map<number, { sku: string; baseUnit: string; quantity: bigint }>();
  for (const item of items) {
    const previous = required.get(item.variantId);
    required.set(item.variantId, {
      sku: item.sku,
      baseUnit: catalog.variants.find((v) => v.id === item.variantId)?.baseUnit ?? "",
      quantity: (previous?.quantity ?? 0n) + BigInt(item.baseQuantityMilli),
    });
  }
  return [...required].flatMap(([variantId, item]) => {
    const available = availableStock(catalog, allocations, sellerId, variantId, at);
    if (available >= item.quantity) return [];
    return [
      {
        variantId,
        sku: item.sku,
        baseUnit: item.baseUnit,
        requiredMilli: String(item.quantity),
        availableMilli: String(available),
      },
    ];
  });
}

/**
 * Consumes eligible stock in receipt order and appends costed movements to the same transaction snapshot.
 * @param catalog - Reference batches and variant units.
 * @param state - Mutable transaction snapshot holding allocations and movements.
 * @param sellerId - Seller who owns the allocation used for fulfillment.
 * @param orderId - Order recorded on each movement.
 * @param items - Saved line quantities in base units.
 * @param at - Eligibility timestamp and movement timestamp.
 * @throws OrderError if the order has a stock shortage before any deduction.
 */
export function deductFifo(
  catalog: OrderCatalog,
  state: Pick<OrderState, "allocations" | "movements">,
  sellerId: number,
  orderId: string,
  items: readonly Pick<OrderLineSnapshot, "variantId" | "sku" | "baseQuantityMilli">[],
  at: string,
) {
  if (orderShortages(catalog, state.allocations, sellerId, items, at).length) {
    throw new OrderError("SHORT_STOCK");
  }
  for (const line of items) {
    let outstanding = BigInt(line.baseQuantityMilli);
    for (const { batch, allocation } of eligibleAllocations(
      catalog,
      state.allocations,
      sellerId,
      line.variantId,
      at,
    )) {
      if (!outstanding) break;
      const available = BigInt(allocation.remainingMilli);
      const quantity = available < outstanding ? available : outstanding;
      allocation.remainingMilli = String(available - quantity);
      outstanding -= quantity;
      state.movements.push({
        orderId,
        sellerId,
        variantId: line.variantId,
        allocationId: allocation.id,
        batchId: batch.id,
        quantityMilli: String(quantity),
        costPerBaseUnit: batch.costPerBaseUnit,
        cost: String(roundAmount(quantity * BigInt(batch.costPerBaseUnit), quantityScale)),
        at,
      });
    }
  }
}
