/**
 * Provides staff downloads of saved invoice snapshots.
 * @module order-documents
 */

import { z } from "zod";
import { staffInvoiceDocuments } from "@/server/composition/invoice-documents";
import {
  invoicePdfResponse,
  invoiceResponse,
  orderId,
  orderQuery,
  orderResponse,
} from "@/server/orders/http";

const download = z.strictObject({ format: z.enum(["json", "pdf"]).default("json") });

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/**
 * Serves the existing JSON attachment or an explicitly requested private PDF.
 * Both formats enforce the current staff grant, order visibility and final state.
 * @serviceId order-documents
 */
export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return orderResponse(async (actor, service) => {
    const id = orderId((await params).id);
    const { format } = orderQuery(request, download);
    if (format === "json") return invoiceResponse(await service.invoice(actor, id));
    const bytes = await staffInvoiceDocuments(service).getFinalPdf(actor, id);
    return invoicePdfResponse(bytes);
  });
}
