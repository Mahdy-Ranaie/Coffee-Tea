import "server-only";

import { join } from "node:path";
import { S3Client } from "@aws-sdk/client-s3";
import type { IOrderDocuments, InvoicePdfStore } from "@/application/interfaces/order-documents";
import { FinalInvoiceDocuments } from "@/application/services/final-invoice-documents";
import type { OrderInvoice } from "@/domain/entities/order";
import type { OrderService } from "@/application/services/order-service";
import { renderInvoicePdf } from "@/infrastructure/documents/invoice-pdf";
import {
  LocalInvoicePdfStore,
  S3InvoicePdfStore,
} from "@/infrastructure/documents/invoice-pdf-store";
import { getShopTimeZone } from "@/server/config/shop";
import { getPreferences } from "./preferences";

/** Resolves only the approved private backend. Production requires HTTPS and SDK credentials. */
function invoiceStore(): InvoicePdfStore {
  if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
    return new LocalInvoicePdfStore(join(process.cwd(), "data", "runtime", "invoice-pdf"));
  }
  const bucket = process.env.PRODUCT_FLOW_INVOICE_S3_BUCKET;
  const region = process.env.PRODUCT_FLOW_INVOICE_S3_REGION;
  const endpoint = process.env.PRODUCT_FLOW_INVOICE_S3_ENDPOINT;
  if (!bucket || !region || !endpoint) throw new Error("Private invoice storage is unavailable.");
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("Invalid invoice storage endpoint.");
  }
  return new S3InvoicePdfStore(new S3Client({ region, endpoint, forcePathStyle: true }), bucket);
}

let documents: FinalInvoiceDocuments | undefined;

/** Renders only a snapshot already authorized by the calling staff or customer service. */
export async function authorizedInvoicePdf(invoice: OrderInvoice) {
  const { locale } = await getPreferences();
  documents ??= new FinalInvoiceDocuments(invoiceStore(), renderInvoicePdf, getShopTimeZone());
  return documents.forAuthorizedInvoice(invoice, locale);
}

/** Binds the staff invoice grant and seller scope before accessing private document storage. */
export function staffInvoiceDocuments(
  orders: Pick<OrderService, "invoice">,
): Pick<IOrderDocuments, "getFinalPdf"> {
  return {
    /** @inheritDoc */
    async getFinalPdf(actor, orderId) {
      const invoice = await orders.invoice(actor, orderId);
      return authorizedInvoicePdf(invoice);
    },
  };
}
