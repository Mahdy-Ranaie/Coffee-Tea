import "server-only";

import type { OrderActor } from "@/application/dto/orders";
import { parseGridQuery } from "@/application/validation/grid-query";
import { orderIdSchema } from "@/application/validation/orders";
import { OrderError, type OrderErrorCode } from "@/domain/errors/order-error";
import { requireOrderApiActor } from "@/server/authorization/orders";
import { getAuthorizationRuntime } from "@/server/composition/authorization";
import { isAuthorizationError } from "@/application/services/authorization-service";
import { readBoundedJson } from "@/server/authentication/http";
import { createOrderService } from "@/server/composition/orders";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";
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
/** Resolves a staff actor, invokes the use case and maps domain errors to private uncached responses. */
export async function orderResponse<T>(
  operation: (
    actor: OrderActor,
    service: Awaited<ReturnType<typeof createOrderService>>,
  ) => Promise<T>,
) {
  return businessResponse(async () =>
    operation(await requireOrderApiActor(), await createOrderService()),
  );
}

/** Validates the request body before keeping grants stable across the business write transaction. */
export async function orderMutationResponse<T>(
  request: Request,
  operation: (
    actor: OrderActor,
    service: Awaited<ReturnType<typeof createOrderService>>,
    body: unknown,
  ) => Promise<T>,
  status = 200,
) {
  return businessResponse(async () => {
    const body = await orderBody(request);
    if (isolatedSqlSelected())
      return operation(await requireOrderApiActor(), await createOrderService(), body);
    const runtime = await getAuthorizationRuntime();
    if (!runtime) throw new OrderError("UNAUTHENTICATED");
    return runtime.repository.withStableRead(async () =>
      operation(await requireOrderApiActor(), await createOrderService(), body),
    );
  }, status);
}

/** Maps domain failures and successes to an uncached response without exposing internal error details. */
export async function businessResponse<T>(operation: () => Promise<T>, status = 200) {
  try {
    const data = await operation();
    return data instanceof Response ? data : response({ ok: true, data }, status);
  } catch (error) {
    if (error instanceof OrderError) {
      const fields = error.field ? { [error.field]: [error.code] } : undefined;
      return response({ ok: false, error: { code: error.code, fields } }, statusCodes[error.code]);
    }
    if (isAuthorizationError(error)) {
      return response(
        {
          ok: false,
          error: { code: error.code === "UNAVAILABLE" ? "INTERNAL_ERROR" : error.code },
        },
        error.code === "UNAVAILABLE" ? 503 : statusCodes[error.code],
      );
    }

    console.error("Business request failed.", error instanceof Error ? error.name : "UnknownError");
    return response({ ok: false, error: { code: "INTERNAL_ERROR" } }, 500);
  }
}

/** Validates unique query parameters against the endpoint's grid schema. */
export function orderQuery<Shape extends ZodRawShape>(request: Request, schema: ZodObject<Shape>) {
  const parsed = parseGridQuery(schema, new URL(request.url).searchParams);
  if (!parsed.ok) throw new OrderError("INVALID_INPUT", Object.keys(parsed.fields)[0]);
  return parsed.data;
}

/** Validates a route identifier and hides malformed values behind the standard not-found response. */
export function orderId(id: string) {
  if (!orderIdSchema.safeParse(id).success) throw new OrderError("NOT_FOUND");
  return id;
}

/** Accepts JSON mutation bodies and rejects a foreign Origin header when one is supplied. */
export async function orderBody(request: Request): Promise<unknown> {
  const origin = request.headers.get("origin");
  if (origin) {
    const url = new URL(request.url);
    const hostOrigin = url.protocol + "//" + request.headers.get("host");
    if (origin !== url.origin && origin !== hostOrigin) throw new OrderError("FORBIDDEN");
  }
  const body = await readBoundedJson(request, 256 * 1024);
  if (body === undefined) throw new OrderError("INVALID_INPUT");
  return body;
}

/** Returns an invoice snapshot as a private, downloadable JSON attachment. */
export function invoiceResponse(invoice: unknown) {
  return Response.json(invoice, {
    headers: {
      ...privateHeaders,
      "Content-Disposition": 'attachment; filename="product-flow-invoice.json"',
    },
  });
}

/** Returns a private, uncached PDF attachment without exposing the underlying storage address. */
export function invoicePdfResponse(bytes: Uint8Array) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="product-flow-invoice.pdf"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
