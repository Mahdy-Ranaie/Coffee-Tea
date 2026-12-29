import "server-only";
import { CustomerStatus } from "@/domain/entities/status";

import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { ICustomerDashboardRepository } from "@/application/interfaces/customer-dashboard-repository";
import { orderStatuses } from "@/domain/entities/order";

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
        LEFT JOIN dbo.invoices final_invoice
          ON final_invoice.order_id = o.id AND final_invoice.kind = N'final'
        WHERE o.customer_id = c.id
          AND (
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
          )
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
}
