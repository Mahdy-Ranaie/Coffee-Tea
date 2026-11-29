import { customerGridSchema, productGridSchema } from "@/application/validation/orders";
import { orderQuery, orderResponse } from "@/server/orders/http";
import { OrderError } from "@/domain/errors/order-error";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function GET(request: Request) {
  const kind = new URL(request.url).searchParams.get("kind");
  if (kind === "customers") {
    return orderResponse((actor, service) => {
      const {
        "filter.type": type,
        "filter.group": group,
        ...grid
      } = orderQuery(request, customerGridSchema);
      return service.customers(actor, { ...grid, filters: { type, group } });
    });
  }
  if (kind === "products") {
    return orderResponse((actor, service) => {
      const {
        customerId,
        "filter.category": category,
        ...grid
      } = orderQuery(request, productGridSchema);
      return service.products(actor, customerId, { ...grid, filters: { category } });
    });
  }
  return orderResponse(async () => {
    throw new OrderError("INVALID_INPUT", "kind");
  });
}
