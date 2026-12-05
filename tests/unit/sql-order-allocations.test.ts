import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import type { OrderCatalog } from "@/application/interfaces/order-repository";
import { persistOrderAllocations } from "@/infrastructure/persistence/repositories/sql-server/order-allocations";

const catalog: OrderCatalog = {
  customers: [],
  products: [],
  variants: [],
  units: [],
  prices: [],
  policy: {
    orderPrefix: "PF",
    invoicePrefix: "INV",
    combination: "stack",
    sellerDiscountLimitBps: 0,
    finalOfferLimitBps: 0,
    taxes: [],
    charges: [],
  },
  batches: [
    {
      id: 8,
      variantId: 3,
      receivedAt: "2026-12-01T00:00:00.000Z",
      expiresAt: null,
      costPerBaseUnit: "1000",
    },
    {
      id: 9,
      variantId: 3,
      receivedAt: "2026-12-02T00:00:00.000Z",
      expiresAt: null,
      costPerBaseUnit: "2000",
    },
  ],
};
const context = {
  orderId: 20,
  sellerId: 4,
  occurredAt: new Date("2026-12-03T00:00:00.000Z"),
  items: [{ variantId: 3, sku: "test-sku", baseQuantityMilli: "2250" }],
};

function database(changed = 1) {
  return {
    allocation: {
      findMany: vi.fn().mockResolvedValue([
        { id: 1, batchId: 9, remaining: new Prisma.Decimal(2), version: 3n },
        { id: 2, batchId: 8, remaining: new Prisma.Decimal(1), version: 4n },
      ]),
      updateMany: vi.fn().mockResolvedValue({ count: changed }),
    },
    movement: { createMany: vi.fn().mockResolvedValue({ count: 2 }) },
  };
}

describe("SQL order allocation persistence", () => {
  it("writes versioned balances and FIFO movement rows without reading movement history", async () => {
    const tx = database();
    await persistOrderAllocations(tx, catalog, context);
    expect(tx.allocation.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 1, sellerId: 4, version: 3n },
      data: { remaining: new Prisma.Decimal("0.75"), version: { increment: 1n } },
    });
    expect(tx.movement.createMany).toHaveBeenCalledExactlyOnceWith({
      data: [
        {
          orderId: 20,
          sellerId: 4,
          variantId: 3,
          allocationId: 2,
          batchId: 8,
          quantity: new Prisma.Decimal(1),
          unitCost: 1000n,
          cost: 1000n,
          occurredAt: context.occurredAt,
        },
        {
          orderId: 20,
          sellerId: 4,
          variantId: 3,
          allocationId: 1,
          batchId: 9,
          quantity: new Prisma.Decimal("1.25"),
          unitCost: 2000n,
          cost: 2500n,
          occurredAt: context.occurredAt,
        },
      ],
    });
  });

  it("throws on a stale balance so the enclosing order transaction rolls back", async () => {
    const tx = database(0);
    await expect(persistOrderAllocations(tx, catalog, context)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(tx.movement.createMany).not.toHaveBeenCalled();
  });
});
