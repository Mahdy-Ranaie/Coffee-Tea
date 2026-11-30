import { orderGridSchema } from "@/application/validation/orders";
import { orderMutationResponse, orderQuery, orderResponse } from "@/server/orders/http";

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
  return orderMutationResponse(request, (actor, service, body) => service.create(actor, body), 201);
}
