import { orderBody, orderId, orderResponse } from "@/server/orders/http";
type Context = { params: Promise<{ id: string }> };

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function GET(_request: Request, context: Context) {
  return orderResponse(async (actor, service) =>
    service.detail(actor, orderId((await context.params).id)),
  );
}

export function PATCH(request: Request, context: Context) {
  return orderResponse(async (actor, service) =>
    service.edit(actor, orderId((await context.params).id), await orderBody(request)),
  );
}

export function POST(request: Request, context: Context) {
  return orderResponse(async (actor, service) =>
    service.command(actor, orderId((await context.params).id), await orderBody(request)),
  );
}
