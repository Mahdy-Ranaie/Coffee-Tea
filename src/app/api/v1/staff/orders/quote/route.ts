import { orderBody, orderResponse } from "@/server/orders/http";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function POST(request: Request) {
  return orderResponse(async (actor, service) => service.quote(actor, await orderBody(request)));
}
