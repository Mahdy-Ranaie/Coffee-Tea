import { CustomerOrders } from "@/application/services/customer-orders";
import { customerOrderQuery } from "@/application/validation/orders";
import { requireCustomerApiIdentity } from "@/server/authorization/customer";
import { createCustomerDashboardRepository } from "@/server/composition/orders";
import { businessResponse, orderQuery } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Lists only the current customer's visible orders. Rejects unrecognized scope and filter keys. */
export function GET(request: Request) {
  return businessResponse(async () => {
    const { customerId } = await requireCustomerApiIdentity();
    const { "filter.status": status, ...query } = orderQuery(request, customerOrderQuery);
    const orders = new CustomerOrders(await createCustomerDashboardRepository(), customerId);
    return orders.list({ ...query, filters: { status } });
  });
}
