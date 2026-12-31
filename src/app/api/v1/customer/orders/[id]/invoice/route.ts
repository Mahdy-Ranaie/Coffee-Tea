import { CustomerOrders } from "@/application/services/customer-orders";
import { OrderError } from "@/domain/errors/order-error";
import { requireCustomerApiIdentity } from "@/server/authorization/customer";
import { authorizedInvoicePdf } from "@/server/composition/invoice-documents";
import { createCustomerDashboardRepository } from "@/server/composition/orders";
import { businessResponse, invoicePdfResponse, orderId } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Authorizes ownership on every download before reading or creating any private document. */
export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return businessResponse(async () => {
    const { customerId } = await requireCustomerApiIdentity();
    const id = orderId((await params).id);
    if (new URL(request.url).searchParams.size) throw new OrderError("INVALID_INPUT");
    const orders = new CustomerOrders(await createCustomerDashboardRepository(), customerId);
    return invoicePdfResponse(await authorizedInvoicePdf(await orders.invoice(id)));
  });
}
