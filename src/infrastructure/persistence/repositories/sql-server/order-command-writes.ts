import "server-only";

import type { Prisma } from "@prisma/client";
import type {
  OrderAcceptance,
  OrderAudit,
  OrderInvoice,
  OrderRecord,
  OrderStatus,
  OrderStatusEvent,
} from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";

/** Command effects derived from the previously locked order and its current revision. */
export interface SqlOrderCommandEffects {
  order: OrderRecord;
  expectedVersion: bigint;
  previousStatus: OrderStatus;
  audit: OrderAudit;
  transition?: OrderStatusEvent;
  acceptance?: OrderAcceptance;
  invoice?: OrderInvoice;
}

/**
 * Saves the approved command effects, including an optional invoice or
 * acceptance, on the serializable order transaction. The caller owns actor
 * verification, transition rules, and any FIFO work under the same lock.
 * Throws on stale revisions, conflicting effects, or a failed write.
 */
export async function persistSqlOrderCommand(
  transaction: Pick<
    Prisma.TransactionClient,
    "order" | "orderRevision" | "acceptance" | "invoice" | "statusEvent" | "orderAudit"
  >,
  effects: SqlOrderCommandEffects,
): Promise<void> {
  const { order, expectedVersion, previousStatus, audit, transition, acceptance, invoice } =
    effects;
  if (
    audit.orderId !== order.id ||
    audit.revision !== order.revision ||
    (transition &&
      (transition.orderId !== order.id ||
        transition.actorId !== audit.actorId ||
        transition.previous !== previousStatus ||
        transition.next !== order.status)) ||
    (!transition && previousStatus !== order.status) ||
    (acceptance &&
      (acceptance.orderId !== order.id ||
        acceptance.revision !== order.revision ||
        acceptance.actorId !== audit.actorId)) ||
    (invoice &&
      (invoice.orderId !== order.id ||
        invoice.orderNumber !== order.number ||
        invoice.revision.orderId !== order.id ||
        invoice.revision.revision !== order.revision))
  )
    throw new OrderError("CONFLICT");

  const revision = await transaction.orderRevision.findFirst({
    where: { revision: order.revision, orderRef: { externalId: order.id } },
    select: { id: true, orderId: true },
  });
  if (!revision) throw new OrderError("CONFLICT");
  const changed = await transaction.order.updateMany({
    where: {
      id: revision.orderId,
      currentRevision: order.revision,
      version: expectedVersion,
      status: previousStatus,
    },
    data: {
      status: order.status,
      total: BigInt(order.total),
      updatedAt: new Date(order.updatedAt),
      version: { increment: 1n },
    },
  });
  if (changed.count !== 1) throw new OrderError("CONFLICT");
  if (transition) {
    await transaction.statusEvent.createMany({
      data: [
        {
          orderId: revision.orderId,
          actorId: transition.actorId,
          actorName: transition.actorName,
          previous: transition.previous,
          next: transition.next,
          occurredAt: new Date(transition.at),
          note: transition.note,
        },
      ],
    });
  }
  if (acceptance) {
    await transaction.acceptance.createMany({
      data: [
        {
          revisionId: revision.id,
          actorId: acceptance.actorId,
          actorName: acceptance.actorName,
          occurredAt: new Date(acceptance.at),
          note: acceptance.note,
        },
      ],
    });
  }
  if (invoice) {
    await transaction.invoice.createMany({
      data: [
        {
          // Confirmation and final snapshots share the public invoice number.
          // The confirmed row uses a distinct storage key for SQL uniqueness.
          number: invoice.kind === "confirmed" ? "confirmed:" + invoice.orderId : invoice.number,
          orderId: revision.orderId,
          revisionId: revision.id,
          kind: invoice.kind,
          occurredAt: new Date(invoice.at),
          total: BigInt(invoice.totals.total),
          snapshot: JSON.stringify(invoice),
        },
      ],
    });
  }
  await transaction.orderAudit.createMany({
    data: [
      {
        revisionId: revision.id,
        actorId: audit.actorId,
        action: audit.action,
        occurredAt: new Date(audit.at),
      },
    ],
  });
}
