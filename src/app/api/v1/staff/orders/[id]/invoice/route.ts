/**
 * Provides staff downloads of saved invoice snapshots.
 * @module order-documents
 */

import { invoiceResponse, orderId, orderResponse } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/**
 * Downloads a saved invoice after the order service checks the staff actor's access.
 * Returns the typed order error response when the order or invoice is unavailable.
 * @serviceId order-documents
 */
export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return orderResponse(async (actor, service) => {
    return invoiceResponse(await service.invoice(actor, orderId((await params).id)));
  });
}
