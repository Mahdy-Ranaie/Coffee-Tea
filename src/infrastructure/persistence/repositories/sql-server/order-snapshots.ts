import "server-only";

import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { discountSchema } from "@/application/validation/orders";
import { orderStatuses } from "@/domain/entities/order";
import { sqlPricingPolicySchema } from "./order-pricing-context";

const money = z.string().regex(/^\d+$/);
const id = z.int().positive();
const utc = z.iso.datetime();
export const orderTotalsSchema = z.object({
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
  totals: orderTotalsSchema,
});
export const itemSchema = z.object({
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
  totals: orderTotalsSchema,
});

/** Validates the final payload against its relational order and invoice references. */
export function parseFinalInvoice(
  orderId: string,
  invoice: { snapshot: string; number: string; total: bigint },
) {
  const saved = sqlInvoiceSnapshotSchema.parse(JSON.parse(invoice.snapshot));
  if (
    saved.orderId !== orderId ||
    saved.number !== invoice.number ||
    saved.kind !== "final" ||
    saved.totals.total !== String(invoice.total)
  ) {
    throw new Error("SQL invoice snapshot differs from its stored references.");
  }
  return saved;
}

/**
 * Loads an order inside the supplied transaction with owner scope, its
 * current immutable revision and lines, current acceptance, and invoice kinds.
 * Invalid snapshots or conflicting relational references fail closed.
 */
export async function readSqlOrderSnapshot(
  transaction: Pick<Prisma.TransactionClient, "order" | "orderRevision" | "invoice" | "$queryRaw">,
  externalId: string,
  ownerId: number | null,
  includeFinalInvoice = false,
) {
  const header = await transaction.order.findFirst({
    where: { externalId, ...(ownerId === null ? {} : { creatorId: ownerId }) },
    select: {
      id: true,
      version: true,
      currentRevision: true,
      customerId: true,
      number: true,
      creatorId: true,
      creatorName: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      total: true,
    },
  });
  if (!header) return null;
  const saved = await transaction.orderRevision.findUnique({
    where: { orderId_revision: { orderId: header.id, revision: header.currentRevision } },
    select: {
      revision: true,
      snapshot: true,
      acceptance_revisionRef: {
        select: { actorId: true, actorName: true, occurredAt: true, note: true },
      },
      orderItem_revisionRef: {
        select: { snapshot: true, productId: true, variantId: true },
        orderBy: { lineNumber: "asc" },
      },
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
  const invoiceState = await readInvoiceState(transaction, header.id, includeFinalInvoice);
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
    ...invoiceState,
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

/** Loads invoice kinds, with only the final payload when the detail view needs it. */
async function readInvoiceState(
  transaction: Pick<Prisma.TransactionClient, "invoice" | "$queryRaw">,
  orderId: number,
  includeFinalInvoice: boolean,
) {
  const kindSchema = z.enum(["confirmed", "final"]);
  if (!includeFinalInvoice) {
    const invoices = await transaction.invoice.findMany({
      where: { orderId },
      select: { kind: true },
    });
    return { invoiceKinds: invoices.map(({ kind }) => kindSchema.parse(kind)), finalInvoice: null };
  }
  const invoices = await transaction.$queryRaw<
    { kind: string; number: string; total: bigint; snapshot: string | null }[]
  >`
    SELECT kind, number, total, CASE WHEN kind = N'final' THEN snapshot END AS snapshot
    FROM dbo.invoices
    WHERE order_id = ${orderId};`;
  const invoiceKinds = invoices.map(({ kind }) => kindSchema.parse(kind));
  const invoice = invoices.find(({ kind }) => kind === "final");
  if (invoice?.snapshot === null) throw new Error("SQL final invoice snapshot is missing.");
  return {
    invoiceKinds,
    finalInvoice:
      invoice?.snapshot === undefined
        ? null
        : { snapshot: invoice.snapshot, number: invoice.number, total: invoice.total },
  };
}
