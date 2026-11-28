import "server-only";

import type { OrderActor } from "@/application/dto/orders";
import { parseGridQuery } from "@/application/validation/grid-query";
import { orderIdSchema } from "@/application/validation/orders";
import { OrderError, type OrderErrorCode } from "@/domain/errors/order-error";
import { requireOrderApiActor } from "@/server/authorization/orders";
import { createOrderService } from "@/server/composition/orders";
import type { ApiResult } from "@/types/api";
import type { ZodObject, ZodRawShape } from "zod";

const statusCodes: Record<OrderErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_INPUT: 400,
  CONFLICT: 409,
  ACCEPTANCE_REQUIRED: 409,
  SHORT_STOCK: 409,
  UNAVAILABLE_PRODUCT: 422,
};
const privateHeaders = { "Cache-Control": "private, no-store" };

function response<T>(data: ApiResult<T>, status = 200) {
  return Response.json(data, { status, headers: privateHeaders });
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export async function orderResponse<T>(
  operation: (actor: OrderActor, service: ReturnType<typeof createOrderService>) => Promise<T>,
  status = 200,
) {
  try {
    const actor = await requireOrderApiActor();
    const data = await operation(actor, createOrderService());
    return data instanceof Response ? data : response({ ok: true, data }, status);
  } catch (error) {
    if (error instanceof OrderError) {
      const fields = error.field ? { [error.field]: [error.code] } : undefined;
      return response({ ok: false, error: { code: error.code, fields } }, statusCodes[error.code]);
    }

    console.error(
      "Staff order request failed.",
      error instanceof Error ? error.name : "UnknownError",
    );
    return response({ ok: false, error: { code: "INTERNAL_ERROR" } }, 500);
  }
}

export function orderQuery<Shape extends ZodRawShape>(request: Request, schema: ZodObject<Shape>) {
  const parsed = parseGridQuery(schema, new URL(request.url).searchParams);
  if (!parsed.ok) throw new OrderError("INVALID_INPUT", Object.keys(parsed.fields)[0]);
  return parsed.data;
}

export function orderId(id: string) {
  if (!orderIdSchema.safeParse(id).success) throw new OrderError("NOT_FOUND");
  return id;
}

export async function orderBody(request: Request): Promise<unknown> {
  const origin = request.headers.get("origin");
  if (
    origin &&
    origin !== new URL(request.url).origin &&
    origin !== new URL(request.url).protocol + "//" + request.headers.get("host")
  ) {
    throw new OrderError("FORBIDDEN");
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    throw new OrderError("INVALID_INPUT");
  }
  try {
    return await request.json();
  } catch {
    throw new OrderError("INVALID_INPUT");
  }
}

export function invoiceResponse(invoice: unknown) {
  return Response.json(invoice, {
    headers: {
      ...privateHeaders,
      "Content-Disposition": 'attachment; filename="product-flow-invoice.json"',
    },
  });
}
