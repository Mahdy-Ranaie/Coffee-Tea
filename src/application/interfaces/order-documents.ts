import type { OrderActor } from "@/application/dto/orders";

export interface IOrderDocuments {
  createPreliminaryPdf(actor: OrderActor, orderId: string, revision: number): Promise<Uint8Array>;
  createReviewLink(
    actor: OrderActor,
    orderId: string,
    revision: number,
  ): Promise<{ url: string; expiresAt: string }>;
  getFinalPdf(actor: OrderActor, orderId: string): Promise<Uint8Array>;
}
