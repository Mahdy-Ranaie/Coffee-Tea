import type { InvoicePdfStore, RenderInvoicePdf } from "@/application/interfaces/order-documents";
import type { OrderInvoice } from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";
import type { Locale } from "@/lib/preferences";

/** Uses only the finalized snapshot and layout settings to identify each localized document. */
async function documentKey(invoice: OrderInvoice, locale: Locale, timeZone: string) {
  const identity = JSON.stringify(["invoice-v1", locale, timeZone, invoice]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Fails closed on incomplete output before publication or download. */
function completePdf(bytes: Uint8Array) {
  const text = new TextDecoder();
  if (
    text.decode(bytes.subarray(0, 5)) !== "%PDF-" ||
    !text.decode(bytes.subarray(-32)).trimEnd().endsWith("%%EOF")
  ) {
    throw new Error("Incomplete invoice PDF.");
  }
  return bytes;
}

/**
 * Coordinates localized PDF delivery after authorization. Only in-flight work is shared.
 * @module order-documents
 */
export class FinalInvoiceDocuments {
  private readonly pending = new Map<string, Promise<Uint8Array>>();

  /** Uses one private backend and the configured shop clock for this process. */
  constructor(
    private readonly store: InvoicePdfStore,
    private readonly render: RenderInvoicePdf,
    private readonly timeZone: string,
  ) {}

  /**
   * Accepts a snapshot only after the caller has checked its actor and ownership.
   * Rejects nonfinal snapshots. Failed generation is cleared so a later request can retry.
   */
  async forAuthorizedInvoice(invoice: OrderInvoice, locale: Locale) {
    if (invoice.kind !== "final" || invoice.revision.orderId !== invoice.orderId) {
      throw new OrderError("NOT_FOUND");
    }
    const key = await documentKey(invoice, locale, this.timeZone);
    const existing = this.pending.get(key);
    if (existing) return existing;
    const work = this.getOrCreate(key, invoice, locale);
    this.pending.set(key, work);
    try {
      return await work;
    } finally {
      this.pending.delete(key);
    }
  }

  /** Publishes only complete output. Storage resolves concurrent writers across server processes. */
  private async getOrCreate(key: string, invoice: OrderInvoice, locale: Locale) {
    const stored = await this.store.read(key);
    if (stored) return completePdf(stored);
    const bytes = completePdf(await this.render(invoice, locale, this.timeZone));
    return completePdf(await this.store.putIfAbsent(key, bytes));
  }
}
