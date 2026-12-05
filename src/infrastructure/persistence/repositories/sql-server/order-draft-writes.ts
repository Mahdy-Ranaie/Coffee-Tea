import "server-only";

import { Prisma } from "@prisma/client";
import type {
  OrderAudit,
  OrderItem,
  OrderRecord,
  OrderRevision,
  OrderStatusEvent,
} from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";
import { quantityScale } from "@/domain/services/order-arithmetic";

/** Priced revision, lines and audit produced by the existing order workflow. */
export interface SqlOrderRevisionWrite {
  order: OrderRecord;
  revision: OrderRevision;
  items: readonly OrderItem[];
  audit: OrderAudit;
}

/** Initial draft write including its first status event. */
export interface SqlOrderDraft extends SqlOrderRevisionWrite {
  transition: OrderStatusEvent;
}

/** Validates relational scope before persisting a newly priced revision. */
function validateRevision({ order, revision, items, audit }: SqlOrderRevisionWrite) {
  if (
    order.status !== "DRAFT" ||
    order.revision !== revision.revision ||
    order.id !== revision.orderId ||
    order.customer.id !== revision.customer.id ||
    order.total !== revision.totals.total ||
    items.length === 0 ||
    items.some((item) => item.orderId !== order.id || item.revision !== order.revision) ||
    audit.actorId !== order.creatorId ||
    audit.orderId !== order.id ||
    audit.revision !== order.revision
  )
    throw new OrderError("CONFLICT");
}

/**
 * Persists the initial header, revision, line snapshots and audit together.
 * The application must validate the actor and hold the shared authorization
 * gate in this serializable transaction before pricing or allocating a number.
 * A missing reference or inconsistent snapshot fails the entire transaction.
 */
export async function insertSqlOrderDraft(
  transaction: Pick<
    Prisma.TransactionClient,
    "order" | "orderRevision" | "orderItem" | "unit" | "statusEvent" | "orderAudit"
  >,
  { order, revision, items, transition, audit }: SqlOrderDraft,
): Promise<number> {
  validateRevision({ order, revision, items, audit });
  if (
    order.revision !== 1 ||
    transition.orderId !== order.id ||
    transition.previous !== null ||
    transition.next !== "DRAFT" ||
    transition.actorId !== order.creatorId ||
    audit.action !== "order.create"
  )
    throw new OrderError("CONFLICT");

  const header = await transaction.order.create({
    data: {
      externalId: order.id,
      number: order.number,
      creatorId: order.creatorId,
      creatorName: order.creatorName,
      customerId: order.customer.id,
      status: order.status,
      currentRevision: order.revision,
      createdAt: new Date(order.createdAt),
      updatedAt: new Date(order.updatedAt),
      total: BigInt(order.total),
    },
    select: { id: true },
  });
  await appendRevision(transaction, header.id, { order, revision, items, audit });
  await transaction.statusEvent.createMany({
    data: [
      {
        orderId: header.id,
        actorId: transition.actorId,
        actorName: transition.actorName,
        previous: transition.previous,
        next: transition.next,
        occurredAt: new Date(transition.at),
        note: transition.note,
      },
    ],
  });
  return header.id;
}

/**
 * Appends an edited draft revision. Its header must still belong to the same
 * seller and match the original revision and version. Prior revisions and
 * acceptance history are retained. The caller owns authorization and rollback.
 */
export async function editSqlOrderDraft(
  transaction: Pick<
    Prisma.TransactionClient,
    "order" | "orderRevision" | "orderItem" | "unit" | "orderAudit"
  >,
  orderId: number,
  expectedVersion: bigint,
  write: SqlOrderRevisionWrite,
): Promise<void> {
  validateRevision(write);
  const { order, audit } = write;
  if (order.revision < 2 || audit.action !== "order.edit") throw new OrderError("CONFLICT");
  const changed = await transaction.order.updateMany({
    where: {
      id: orderId,
      externalId: order.id,
      creatorId: order.creatorId,
      status: "DRAFT",
      version: expectedVersion,
      currentRevision: order.revision - 1,
    },
    data: {
      currentRevision: order.revision,
      customerId: order.customer.id,
      total: BigInt(order.total),
      updatedAt: new Date(order.updatedAt),
      version: { increment: 1n },
    },
  });
  if (changed.count !== 1) throw new OrderError("CONFLICT");
  await appendRevision(transaction, orderId, write);
}

/** Writes an immutable revision, its lines and audit in the caller's transaction. */
async function appendRevision(
  transaction: Pick<
    Prisma.TransactionClient,
    "orderRevision" | "orderItem" | "unit" | "orderAudit"
  >,
  orderId: number,
  { revision, items, audit }: SqlOrderRevisionWrite,
) {
  const units = await transaction.unit.findMany({
    where: { code: { in: items.map(({ unitId }) => unitId) } },
    select: { id: true, code: true },
  });
  const unitIds = new Map(units.map(({ id, code }) => [code, id]));
  const saved = await transaction.orderRevision.create({
    data: {
      orderId,
      revision: revision.revision,
      customerId: revision.customer.id,
      createdAt: new Date(revision.createdAt),
      notes: revision.notes,
      snapshot: JSON.stringify(revision),
    },
    select: { id: true },
  });
  await transaction.orderItem.createMany({
    data: items.map((item, index) => {
      const unitId = unitIds.get(item.unitId);
      if (unitId === undefined) throw new OrderError("UNAVAILABLE_PRODUCT", "lines");
      return {
        revisionId: saved.id,
        lineNumber: index + 1,
        productId: item.productId,
        variantId: item.variantId,
        unitId,
        quantity: new Prisma.Decimal(item.quantity),
        baseQuantity: new Prisma.Decimal(item.baseQuantityMilli).div(String(quantityScale)),
        snapshot: JSON.stringify(item),
      };
    }),
  });
  await transaction.orderAudit.createMany({
    data: [
      {
        revisionId: saved.id,
        actorId: audit.actorId,
        action: audit.action,
        occurredAt: new Date(audit.at),
      },
    ],
  });
}
