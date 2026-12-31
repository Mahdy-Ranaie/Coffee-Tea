import type { OrderActor } from "@/application/dto/orders";
import type { OrderInvoice } from "@/domain/entities/order";
import type { Locale } from "@/lib/preferences";

/** Private PDF storage accepts only server-derived keys. Failed storage operations reject. */
export interface InvoicePdfStore {
  /** Returns the complete stored document, or null when the key is absent. */
  read(key: string): Promise<Uint8Array | null>;
  /** Publishes a complete document once and returns the winning bytes on a concurrent write. */
  putIfAbsent(key: string, pdf: Uint8Array): Promise<Uint8Array>;
}

/** Renders only the immutable snapshot using the requested language and shop time zone. */
export type RenderInvoicePdf = (
  invoice: OrderInvoice,
  locale: Locale,
  timeZone: string,
) => Promise<Uint8Array>;

/** Order-document contract for authorized actors and recorded revisions. Preliminary documents and review links remain deferred. */
export interface IOrderDocuments {
  /** Produces preliminary PDF bytes for the requested order revision. */
  createPreliminaryPdf(actor: OrderActor, orderId: string, revision: number): Promise<Uint8Array>;
  /** Produces an expiring customer review URL for the requested order revision. */
  createReviewLink(
    actor: OrderActor,
    orderId: string,
    revision: number,
  ): Promise<{ url: string; expiresAt: string }>;
  /**
   * Checks the actor's current invoice grant and order scope before reading or generating a PDF.
   * Rejects unauthorized or unavailable orders and propagates render or storage failures for retry.
   */
  getFinalPdf(actor: OrderActor, orderId: string): Promise<Uint8Array>;
}
