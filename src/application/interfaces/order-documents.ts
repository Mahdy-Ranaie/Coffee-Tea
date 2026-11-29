import type { OrderActor } from "@/application/dto/orders";

/** Deferred order-document delivery contract for authorized actors and recorded revisions. */
export interface IOrderDocuments {
  /** Produces preliminary PDF bytes for the requested order revision. */
  createPreliminaryPdf(actor: OrderActor, orderId: string, revision: number): Promise<Uint8Array>;
  /** Produces an expiring customer review URL for the requested order revision. */
  createReviewLink(
    actor: OrderActor,
    orderId: string,
    revision: number,
  ): Promise<{ url: string; expiresAt: string }>;
  /** Returns PDF bytes for the final invoice of an authorized order. */
  getFinalPdf(actor: OrderActor, orderId: string): Promise<Uint8Array>;
}
