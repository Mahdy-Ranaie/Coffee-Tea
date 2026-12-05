import "server-only";

import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { discountSchema } from "@/application/validation/orders";
import { orderStatuses } from "@/domain/entities/order";
import { sqlPricingPolicySchema } from "./order-pricing-context";

const money = z.string().regex(/^\d+$/);
const id = z.int().positive();
const utc = z.iso.datetime();
const totals = z.object({
  subtotal: money,
  itemDiscount: money,
  orderDiscount: money,
  customerDiscount: money,
  finalDiscount: money,
  discountTotal: money,
  taxTotal: money,
  chargeTotal: money,
  total: money,
  taxes: z.array(z.object({ code: z.string(), amount: money })),
  charges: z.array(z.object({ code: z.string(), amount: money })),
});
const revisionSchema = z.object({
  orderId: z.uuid(),
  revision: id,
  customer: z.object({ id, code: z.string(), name: z.string(), priceList: z.string() }),
  createdAt: utc,
  notes: z.string(),
  orderDiscount: discountSchema,
  useCustomerOffer: z.boolean(),
  customerOfferBps: z.int().nonnegative(),
  policy: sqlPricingPolicySchema,
  totals,
});
const itemSchema = z.object({
  orderId: z.uuid(),
  revision: id,
  productId: id,
  variantId: id,
  productName: z.string(),
  variantName: z.string(),
  sku: z.string(),
  unitId: z.string(),
  unitLabel: z.string(),
  quantity: z.string(),
  quantityMilli: money,
  baseQuantityMilli: money,
  baseFactor: id,
  price: money,
  priceSource: z.enum(["fixed", "list"]),
  discount: discountSchema,
  gross: money,
  itemDiscount: money,
});

/** Validates the immutable final-invoice payload before returning it to a route. */
export const sqlInvoiceSnapshotSchema = z.object({
  kind: z.enum(["confirmed", "final"]),
  number: z.string(),
  orderId: z.uuid(),
  orderNumber: z.string(),
  at: utc,
  revision: revisionSchema,
  items: z.array(itemSchema.omit({ orderId: true, revision: true })),
  finalOffer: discountSchema.optional(),
  totals,
});

/**
 * Loads an order inside the supplied transaction with owner scope, its
 * current immutable revision and lines, current acceptance, and invoice kinds.
 * Invalid snapshots or conflicting relational references fail closed.
 */
export async function readSqlOrderSnapshot(
  transaction: Pick<Prisma.TransactionClient, "order" | "orderRevision" | "invoice">,
  externalId: string,
  ownerId: number | null,
) {
  const header = await transaction.order.findFirst({
    where: { externalId, ...(ownerId === null ? {} : { creatorId: ownerId }) },
  });
  if (!header) return null;
  const saved = await transaction.orderRevision.findUnique({
    where: { orderId_revision: { orderId: header.id, revision: header.currentRevision } },
    include: {
      acceptance_revisionRef: true,
      orderItem_revisionRef: { orderBy: { lineNumber: "asc" } },
    },
  });
  if (!saved) throw new Error("SQL order current revision is missing.");
  const revision = revisionSchema.parse(JSON.parse(saved.snapshot));
  const items = saved.orderItem_revisionRef.map((row) => {
    const item = itemSchema.parse(JSON.parse(row.snapshot));
    if (
      item.orderId !== externalId ||
      item.revision !== saved.revision ||
      item.productId !== row.productId ||
      item.variantId !== row.variantId
    ) {
      throw new Error("SQL order line snapshot differs from its stored references.");
    }
    return item;
  });
  if (
    revision.orderId !== externalId ||
    revision.revision !== saved.revision ||
    revision.customer.id !== header.customerId ||
    items.length === 0
  ) {
    throw new Error("SQL order revision snapshot differs from its stored references.");
  }
  const acceptance = saved.acceptance_revisionRef;
  const invoices = await transaction.invoice.findMany({
    where: { orderId: header.id },
    select: { kind: true },
  });
  return {
    internalId: header.id,
    version: header.version,
    order: {
      id: externalId,
      number: header.number,
      creatorId: header.creatorId,
      creatorName: header.creatorName,
      customer: revision.customer,
      status: z.enum(orderStatuses).parse(header.status),
      revision: saved.revision,
      createdAt: header.createdAt.toISOString(),
      updatedAt: header.updatedAt.toISOString(),
      total: String(header.total),
    },
    revision,
    items,
    invoiceKinds: invoices.map(({ kind }) => z.enum(["confirmed", "final"]).parse(kind)),
    acceptance: acceptance
      ? {
          orderId: externalId,
          revision: saved.revision,
          actorId: acceptance.actorId,
          actorName: acceptance.actorName,
          at: acceptance.occurredAt.toISOString(),
          note: acceptance.note,
        }
      : undefined,
  };
}
