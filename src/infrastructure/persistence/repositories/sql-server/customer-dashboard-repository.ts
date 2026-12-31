import "server-only";

import { CustomerStatus } from "@/domain/entities/status";

import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import type {
  CustomerOrderQuery,
  ICustomerDashboardRepository,
} from "@/application/interfaces/customer-dashboard-repository";
import { orderStatuses } from "@/domain/entities/order";

import { customerOrderDetail } from "@/application/services/customer-orders";
import { gridContains } from "./grid-search";
import { itemSchema, parseFinalInvoice, orderTotalsSchema } from "./order-snapshots";

/** The portal exposes only previously submitted and accepted or confirmed orders. */
const visibility = Prisma.sql`(
            o.status IN (N'CONFIRMED', N'PROCESSING', N'READY', N'COMPLETED')
            OR (o.status = N'CANCELLED' AND EXISTS (
              SELECT 1 FROM dbo.invoices i WHERE i.order_id = o.id AND i.kind = N'confirmed'
            ))
            OR (
              (o.status = N'PENDING' OR (o.status = N'CANCELLED' AND EXISTS (
                SELECT 1 FROM dbo.order_status_events event
                WHERE event.order_id = o.id AND event.previous = N'PENDING' AND event.next = N'CANCELLED'
              )))
              AND EXISTS (
                SELECT 1 FROM dbo.order_revisions revision
                JOIN dbo.order_acceptances acceptance ON acceptance.revision_id = revision.id
                WHERE revision.order_id = o.id AND revision.revision = o.current_revision
              )
            )
          )`;

const orderFields = Prisma.sql`o.external_id AS id, o.number, o.status, o.created_at,
  CONVERT(varchar(20), o.total) AS total, final_invoice.number AS invoice_number`;
const finalJoin = Prisma.sql`LEFT JOIN dbo.invoices final_invoice
  ON final_invoice.order_id = o.id AND final_invoice.kind = N'final' AND o.status = N'COMPLETED'`;
const orderColumns = {
  number: Prisma.sql`o.number`,
  createdAt: Prisma.sql`o.created_at`,
  status: Prisma.sql`o.status`,
  total: Prisma.sql`o.total`,
};

/** Applies active customer ownership before any order, line or invoice data is read. */
function ownedOrders(customerId: number, joins = Prisma.empty) {
  return Prisma.sql`FROM dbo.orders o JOIN dbo.customers c ON c.id = o.customer_id ${joins}
    WHERE c.id = ${customerId} AND c.status_id = ${CustomerStatus.ACTIVE.id} AND ${visibility}`;
}

const summarySchema = z.object({
  id: z.uuid(),
  number: z.string(),
  status: z.enum(orderStatuses),
  created_at: z.date(),
  total: z.string().regex(/^\d+$/),
  invoice_number: z.string().nullable(),
});

/** Maps the bounded SQL result to the same display fields used by the dashboard. */
function summary(row: z.infer<typeof summarySchema>) {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    total: row.total,
    ...(row.invoice_number === null ? {} : { invoiceNumber: row.invoice_number }),
  };
}

const rowSchema = z.object({
  name: z.string(),
  code: z.string(),
  mobile: z.string(),
  number: z.string().nullable(),
  status: z.enum(orderStatuses).nullable(),
  created_at: z.date().nullable(),
  total: z.string().regex(/^\d+$/).nullable(),
  invoice_number: z.string().nullable(),
});

/** Reads the active customer's profile and recent orders from the runtime connection. */
export class SqlServerCustomerDashboardRepository implements ICustomerDashboardRepository {
  /** Receives the verified runtime Prisma client or its transaction client. */
  constructor(private readonly client: Pick<PrismaClient, "$queryRaw">) {}

  /** @inheritDoc */
  async readDashboard(customerId: number) {
    if (!Number.isInteger(customerId) || customerId < 1 || customerId > 2147483647) return null;
    const rows = await this.client.$queryRaw<unknown>`
      SELECT c.name, c.code, COALESCE(c.mobile, N'') AS mobile,
             recent.number, recent.status, recent.created_at, recent.total, recent.invoice_number
      FROM dbo.customers c
      OUTER APPLY (
        SELECT TOP (10) o.number, o.status, o.created_at, o.external_id,
               CONVERT(varchar(20), o.total) AS total, final_invoice.number AS invoice_number
        FROM dbo.orders o
        ${finalJoin}
        WHERE o.customer_id = c.id
          AND ${visibility}
        ORDER BY o.created_at DESC, o.external_id COLLATE Latin1_General_100_BIN2
      ) recent
      WHERE c.id = ${customerId} AND c.status_id = ${CustomerStatus.ACTIVE.id}
      ORDER BY recent.created_at DESC, recent.external_id COLLATE Latin1_General_100_BIN2;
    `;
    const parsed = z.array(rowSchema).safeParse(rows);
    if (!parsed.success) throw new Error("SQL Server returned an invalid customer dashboard.");
    const [profile] = parsed.data;
    if (!profile) return null;
    const orders = parsed.data.flatMap(({ number, status, created_at, total, invoice_number }) => {
      if (number === null) return [];
      if (status === null || created_at === null || total === null) {
        throw new Error("SQL Server returned an incomplete order summary.");
      }
      return [
        {
          number,
          status,
          createdAt: created_at.toISOString(),
          total,
          ...(invoice_number === null ? {} : { invoiceNumber: invoice_number }),
        },
      ];
    });
    const { name, code, mobile } = profile;
    return { profile: { name, code, mobile }, orders };
  }

  /** @inheritDoc */
  async findOrders(customerId: number, query: CustomerOrderQuery) {
    const { page, pageSize, search, filters, sortBy, sortOrder } = query;
    const searchTerm = search
      ? Prisma.sql`AND o.number COLLATE Latin1_General_100_CI_AS_SC LIKE ${gridContains(search)} ESCAPE '~'`
      : Prisma.empty;
    const status = filters.status ? Prisma.sql`AND o.status = ${filters.status}` : Prisma.empty;
    const scope = Prisma.sql`${ownedOrders(customerId)} ${searchTerm} ${status}`;
    const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const order = Prisma.sql`${orderColumns[sortBy]} ${direction}, o.external_id COLLATE Latin1_General_100_BIN2`;
    const rows = await this.client.$queryRaw<unknown>`
      WITH visible AS (
        SELECT o.id, o.external_id, o.number, o.status, o.created_at, o.total
        ${scope}
      )
      SELECT totals.matches, paged.*
      FROM (SELECT COUNT(*) AS matches FROM visible) totals
      OUTER APPLY (
        SELECT ${orderFields}, ROW_NUMBER() OVER (ORDER BY ${order}) AS position FROM visible o
        ${finalJoin}
        ORDER BY ${order}
        OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY
      ) paged
      ORDER BY paged.position;
    `;
    const parsed = z
      .array(z.object({ matches: z.int().nonnegative(), id: z.uuid().nullable() }).passthrough())
      .parse(rows);
    const total = parsed[0]?.matches ?? 0;
    const items = parsed
      .filter((row) => row.id !== null)
      .map((row) => summary(summarySchema.parse(row)));
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  /** @inheritDoc */
  async readOrder(customerId: number, orderId: string) {
    const rows = await this.client.$queryRaw<unknown>`
      SELECT ${orderFields}, JSON_QUERY(r.snapshot, '$.totals') AS saved_totals,
        JSON_QUERY(final_invoice.snapshot, '$.totals') AS final_totals,
        JSON_VALUE(r.snapshot, '$.customer.id') AS owner_id,
        JSON_VALUE(r.snapshot, '$.orderId') AS revision_order_id,
        i.snapshot AS line_snapshot, r.revision, i.product_id, i.variant_id
      ${ownedOrders(
        customerId,
        Prisma.sql`
        JOIN dbo.order_revisions r ON r.order_id = o.id AND r.revision = o.current_revision
        JOIN dbo.order_items i ON i.revision_id = r.id
        ${finalJoin}
      `,
      )}
      AND o.external_id = ${orderId}
      ORDER BY i.line_number;
    `;
    const parsed = z
      .array(
        summarySchema.extend({
          saved_totals: z.string(),
          final_totals: z.string().nullable(),
          owner_id: z.string(),
          revision_order_id: z.uuid(),
          line_snapshot: z.string(),
          revision: z.int(),
          product_id: z.int(),
          variant_id: z.int(),
        }),
      )
      .parse(rows);
    const first = parsed[0];
    if (!first) return null;
    if (
      first.owner_id !== String(customerId) ||
      first.revision_order_id !== orderId ||
      first.id !== orderId
    ) {
      throw new Error("Invalid owned order revision.");
    }
    const items = parsed.map((row) => {
      const item = itemSchema.parse(JSON.parse(row.line_snapshot));
      if (
        item.orderId !== orderId ||
        item.revision !== first.revision ||
        item.productId !== row.product_id ||
        item.variantId !== row.variant_id
      ) {
        throw new Error("Invalid owned order line.");
      }
      return item;
    });
    const totals = orderTotalsSchema.parse(JSON.parse(first.final_totals ?? first.saved_totals));
    if (totals.total !== first.total || (first.invoice_number !== null && !first.final_totals)) {
      throw new Error("Invalid owned order totals.");
    }
    return customerOrderDetail(summary(first), items, totals);
  }

  /** @inheritDoc */
  async readFinalInvoice(customerId: number, orderId: string) {
    const rows = await this.client.$queryRaw<unknown>`
      SELECT i.snapshot, i.number, i.total
      ${ownedOrders(customerId, Prisma.sql`JOIN dbo.invoices i ON i.order_id = o.id AND i.kind = N'final'`)}
      AND o.external_id = ${orderId} AND o.status = N'COMPLETED';
    `;
    const [invoice] = z
      .array(z.object({ snapshot: z.string(), number: z.string(), total: z.bigint() }))
      .parse(rows);
    return invoice ? parseFinalInvoice(orderId, invoice) : null;
  }
}
