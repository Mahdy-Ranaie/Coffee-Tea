import { OrderError } from "@/domain/errors/order-error";
import { invoiceResponse, orderId, orderResponse } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return orderResponse(async (actor, service) => {
    const { invoice } = await service.detail(actor, orderId((await params).id));
    if (!invoice) throw new OrderError("NOT_FOUND");
    return invoiceResponse(invoice);
  });
}
