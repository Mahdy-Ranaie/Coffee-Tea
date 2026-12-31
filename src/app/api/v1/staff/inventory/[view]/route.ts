import type { NextRequest } from "next/server";
import { parseGridQuery } from "@/application/validation/grid-query";
import { inventoryReadQuery, isInventoryReadView } from "@/application/validation/inventory-read";
import { requireInventoryRead } from "@/application/services/inventory-read";
import { isAuthorizationError } from "@/application/services/authorization-service";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { createInventoryReader, inventoryReadConfigured } from "@/server/composition/inventory";

const headers = { "Cache-Control": "private, no-store" };

/** Retrieves a bounded authorized collection. No client-supplied actor, cost or seller scope is accepted. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;
  if (!isInventoryReadView(view))
    return Response.json({ ok: false, code: "missing" }, { status: 404, headers });
  if (!inventoryReadConfigured())
    return Response.json({ ok: false, code: "unavailable" }, { status: 503, headers });
  try {
    const actor = await currentAuthorization(await getCurrentIdentity());
    const scope = requireInventoryRead(actor, view);
    const query = parseGridQuery(inventoryReadQuery, request.nextUrl.searchParams);
    if (!query.ok)
      return Response.json(
        { ok: false, code: "invalid", fields: query.fields },
        { status: 400, headers },
      );
    const reader = await createInventoryReader();
    return Response.json(
      { ok: true, data: await reader.list(view, query.data, scope) },
      { headers },
    );
  } catch (error) {
    const status = isAuthorizationError(error)
      ? error.code === "UNAUTHENTICATED"
        ? 401
        : error.code === "FORBIDDEN"
          ? 403
          : 503
      : 503;
    return Response.json(
      { ok: false, code: status === 503 ? "unavailable" : "forbidden" },
      { status, headers },
    );
  }
}
