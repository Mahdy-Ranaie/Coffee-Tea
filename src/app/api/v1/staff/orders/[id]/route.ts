import { orderId, orderMutationResponse, orderResponse } from "@/server/orders/http";
type Context = { params: Promise<{ id: string }> };

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function GET(_request: Request, context: Context) {
  return orderResponse(async (actor, service) =>
    service.detail(actor, orderId((await context.params).id)),
  );
}

export function PATCH(request: Request, context: Context) {
  return orderMutationResponse(request, async (actor, service, body) =>
    service.edit(actor, orderId((await context.params).id), body),
  );
}

export function POST(request: Request, context: Context) {
  return orderMutationResponse(request, async (actor, service, body) =>
    service.command(actor, orderId((await context.params).id), body),
  );
}
