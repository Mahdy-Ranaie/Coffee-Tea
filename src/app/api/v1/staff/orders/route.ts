import { orderGridSchema } from "@/application/validation/orders";
import { orderBody, orderQuery, orderResponse } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function GET(request: Request) {
  return orderResponse((actor, service) => {
    const {
      scope,
      "filter.status": status,
      "filter.seller": seller,
      "filter.customer": customer,
      "filter.from": from,
      "filter.to": to,
      ...grid
    } = orderQuery(request, orderGridSchema);
    return service.list(actor, scope, { ...grid, filters: { status, seller, customer, from, to } });
  });
}

export function POST(request: Request) {
  return orderResponse(
    async (actor, service) => service.create(actor, await orderBody(request)),
    201,
  );
}
