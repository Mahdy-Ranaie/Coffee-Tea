import "server-only";

import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { OrderQuery, OrderRow, OrderSort } from "@/application/dto/orders";
import type { IOrderReadRepository } from "@/application/interfaces/order-repository";
import { orderStatuses, type OrderStatus } from "@/domain/entities/order";
import { readSqlOrderSnapshot, sqlInvoiceSnapshotSchema } from "./order-snapshots";
import { gridContains } from "./grid-search";

const status = z.enum(orderStatuses);
const sqlRow = z.object({
  id: z.uuid(),
  number: z.string(),
  creatorId: z.int().positive(),
  creatorName: z.string(),
  status,
  revision: z.int().positive(),
  createdAt: z.date(),
  updatedAt: z.date(),
  total: z.bigint(),
  customerId: z.int().positive(),
  customerCode: z.string(),
  customerName: z.string(),
  priceList: z.string(),
  accepted: z.boolean(),
});
const fields = Prisma.sql`
  SELECT o.external_id AS id,o.number,o.creator_id AS creatorId,o.creator_name AS creatorName,
    o.status,o.current_revision AS revision,o.created_at AS createdAt,o.updated_at AS updatedAt,o.total,
    o.customer_id AS customerId,JSON_VALUE(r.snapshot,'$.customer.code') AS customerCode,
    JSON_VALUE(r.snapshot,'$.customer.name') AS customerName,JSON_VALUE(r.snapshot,'$.customer.priceList') AS priceList,
    CAST(CASE WHEN a.id IS NULL THEN 0 ELSE 1 END AS bit) AS accepted`;
const joins = Prisma.sql`FROM dbo.orders o
  LEFT JOIN dbo.order_revisions r ON r.order_id=o.id AND r.revision=o.current_revision
  LEFT JOIN dbo.order_acceptances a ON a.revision_id=r.id`;
const sorts: Record<OrderSort, Prisma.Sql> = {
  number: Prisma.sql`o.number`,
  customer: Prisma.sql`JSON_VALUE(r.snapshot,'$.customer.name')`,
  seller: Prisma.sql`o.creator_name`,
  status: Prisma.sql`CASE o.status WHEN 'DRAFT' THEN 0 WHEN 'PENDING' THEN 1 WHEN 'CONFIRMED' THEN 2
    WHEN 'PROCESSING' THEN 3 WHEN 'READY' THEN 4 WHEN 'COMPLETED' THEN 5 WHEN 'CANCELLED' THEN 6 END`,
  total: Prisma.sql`o.total`,
  createdAt: Prisma.sql`o.created_at`,
  updatedAt: Prisma.sql`o.updated_at`,
};

/** Converts SQL's bounded order rows to the existing DTO without losing rial precision. */
function orderRows(value: unknown): OrderRow[] {
  return z
    .array(sqlRow)
    .parse(value)
    .map(
      ({
        createdAt,
        updatedAt,
        total,
        customerId,
        customerCode,
        customerName,
        priceList,
        ...row
      }) => ({
        ...row,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString(),
        total: String(total),
        customer: { id: customerId, code: customerCode, name: customerName, priceList },
      }),
    );
}

/**
 * Returns a UTC boundary for an inclusive local Jalali date filter. Searches
 * the supported calendar interval and leaves comparison in SQL Server.
 */
function utcBoundary(day: string, formatter: Intl.DateTimeFormat, exclusive: boolean): Date {
  let low = Date.UTC(1800, 0, 1);
  let high = Date.UTC(2300, 0, 1);
  while (low < high) {
    const midpoint = Math.floor((low + high) / 2);
    const parts = Object.fromEntries(
      formatter.formatToParts(midpoint).map(({ type, value }) => [type, value]),
    );
    const date = [parts.year, parts.month, parts.day].join("-");
    if (date < day || (exclusive && date === day)) low = midpoint + 1;
    else high = midpoint;
  }
  return new Date(low);
}

/** Staff order reads scoped in SQL Server by the already verified caller. */
export class SqlServerOrderReader implements IOrderReadRepository {
  private readonly day: Intl.DateTimeFormat;

  /** Receives the verified runtime Prisma client and explicit owner or approved management scope. */
  constructor(
    private readonly client: PrismaClient,
    private readonly ownerId: number | null,
    timeZone: string,
    private readonly readSellers: () => Promise<readonly { id: number; name: string }[]>,
  ) {
    this.day = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }

  /** @inheritDoc */
  async findMany(query: OrderQuery) {
    const { filters, page, pageSize, sortBy, sortOrder, search } = query;
    const escaped = gridContains(search);
    const terms = [this.ownerPredicate()];
    if (filters.status) terms.push(Prisma.sql`o.status = ${filters.status}`);
    if (filters.seller) terms.push(Prisma.sql`o.creator_id = ${Number(filters.seller)}`);
    if (filters.customer) terms.push(Prisma.sql`o.customer_id = ${Number(filters.customer)}`);
    if (filters.from)
      terms.push(Prisma.sql`o.created_at >= ${utcBoundary(filters.from, this.day, false)}`);
    if (filters.to)
      terms.push(Prisma.sql`o.created_at < ${utcBoundary(filters.to, this.day, true)}`);
    if (search)
      terms.push(Prisma.sql`(
      o.number COLLATE Latin1_General_100_CI_AS_SC LIKE ${escaped} ESCAPE '~' OR
      o.creator_name COLLATE Latin1_General_100_CI_AS_SC LIKE ${escaped} ESCAPE '~' OR
      JSON_VALUE(r.snapshot,'$.customer.name') COLLATE Latin1_General_100_CI_AS_SC LIKE ${escaped} ESCAPE '~' OR
      JSON_VALUE(r.snapshot,'$.customer.code') COLLATE Latin1_General_100_CI_AS_SC LIKE ${escaped} ESCAPE '~')`);
    const where = Prisma.join(terms, " AND ");
    const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    return this.client.$transaction(
      async (transaction) => {
        const [count] = await transaction.$queryRaw<{ count: number }[]>`
        SELECT COUNT(*) AS count ${joins} WHERE ${where};
      `;
        const items = orderRows(
          await transaction.$queryRaw`
        ${fields} ${joins} WHERE ${where}
        ORDER BY ${sorts[sortBy]} ${direction}, o.external_id ASC
        OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;
      `,
        );
        const total = count.count;
        return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
      },
      { isolationLevel: "Serializable" },
    );
  }

  /** @inheritDoc */
  getDetail(id: string) {
    return this.client.$transaction(
      async (transaction) => {
        const saved = await readSqlOrderSnapshot(transaction, id, this.ownerId);
        if (!saved) return null;
        const [events, invoice] = await Promise.all([
          transaction.statusEvent.findMany({
            where: { orderId: saved.internalId },
            orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
          }),
          transaction.invoice.findUnique({
            where: { orderId_kind: { orderId: saved.internalId, kind: "final" } },
          }),
        ]);
        const projectedInvoice = invoice
          ? sqlInvoiceSnapshotSchema.parse(JSON.parse(invoice.snapshot))
          : null;
        if (
          projectedInvoice &&
          (projectedInvoice.orderId !== id ||
            projectedInvoice.number !== invoice?.number ||
            projectedInvoice.kind !== "final" ||
            projectedInvoice.totals.total !== String(invoice.total))
        ) {
          throw new Error("SQL invoice snapshot differs from its stored references.");
        }
        return {
          order: saved.order,
          revision: saved.revision,
          items: saved.items,
          acceptance: saved.acceptance ?? null,
          history: events.map(({ previous, next, actorId, actorName, occurredAt, note }) => ({
            orderId: id,
            previous: previous === null ? null : status.parse(previous),
            next: status.parse(next),
            actorId,
            actorName,
            at: occurredAt.toISOString(),
            note,
          })),
          invoice: projectedInvoice,
        };
      },
      { isolationLevel: "Serializable" },
    );
  }

  /** @inheritDoc */
  dashboard() {
    const owner = this.ownerPredicate();
    return this.client.$transaction(
      async (transaction) => {
        const counts = await transaction.$queryRaw<{ status: string; count: number }[]>`
        SELECT o.status,COUNT(*) AS count FROM dbo.orders o WHERE ${owner} GROUP BY o.status;
      `;
        const statuses = Object.fromEntries(orderStatuses.map((code) => [code, 0])) as Record<
          OrderStatus,
          number
        >;
        for (const row of counts) statuses[status.parse(row.status)] = row.count;
        const recent = orderRows(
          await transaction.$queryRaw`
        ${fields} ${joins} WHERE ${owner} ORDER BY o.created_at DESC,o.external_id ASC
        OFFSET 0 ROWS FETCH NEXT 5 ROWS ONLY;
      `,
        );
        return { statuses, recent, total: counts.reduce((sum, row) => sum + row.count, 0) };
      },
      { isolationLevel: "Serializable" },
    );
  }

  /** @inheritDoc */
  async filterOptions() {
    const [sellers, customers] = await Promise.all([
      this.readSellers(),
      this.client.customer.findMany({
        select: { id: true, code: true, name: true },
        orderBy: { id: "asc" },
      }),
    ]);
    return {
      sellers: sellers.map(({ id, name }) => ({ value: String(id), label: name })),
      customers: customers.map(({ id, code, name }) => ({
        value: String(id),
        label: code + " · " + name,
      })),
    };
  }

  /** Applies a fixed ownership predicate or the already authorized management scope. */
  private ownerPredicate() {
    return this.ownerId === null ? Prisma.sql`1 = 1` : Prisma.sql`o.creator_id = ${this.ownerId}`;
  }
}
