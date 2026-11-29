/**
 * Provides staff downloads of saved invoice snapshots.
 * @module order-documents
 */

import { OrderError } from "@/domain/errors/order-error";
import { invoiceResponse, orderId, orderResponse } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/**
 * Downloads a saved invoice after the order service checks the staff actor's access.
 * Returns the typed order error response when the order or invoice is unavailable.
 * @serviceId order-documents
 */
export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return orderResponse(async (actor, service) => {
    const { invoice } = await service.detail(actor, orderId((await params).id));
    if (!invoice) throw new OrderError("NOT_FOUND");
    return invoiceResponse(invoice);
  });
}
