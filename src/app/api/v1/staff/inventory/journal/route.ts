import type { NextRequest } from "next/server";
import { parseGridQuery } from "@/application/validation/grid-query";
import { inventoryReadQuery } from "@/application/validation/inventory-read";
import { requireInventoryRead } from "@/application/services/inventory-read";
import {
  AuthorizationError,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { createInventoryReader, inventoryReadConfigured } from "@/server/composition/inventory";
const headers = { "Cache-Control": "private, no-store" };
/** Authoritative management journal for authorized all-location movement readers. */
export async function GET(request: NextRequest) {
  try {
    if (!inventoryReadConfigured()) throw new AuthorizationError("UNAVAILABLE");
    const scope = requireInventoryRead(
      await currentAuthorization(await getCurrentIdentity()),
      "movements",
    );
    if (scope.sellerId !== null) throw new AuthorizationError("FORBIDDEN");
    const query = parseGridQuery(inventoryReadQuery, request.nextUrl.searchParams);
    if (!query.ok)
      return Response.json(
        { ok: false, code: "invalid", fields: query.fields },
        { headers, status: 400 },
      );
    return Response.json(
      { ok: true, data: await (await createInventoryReader()).listJournal(query.data, scope) },
      { headers },
    );
  } catch (error) {
    const code = isAuthorizationError(error) ? error.code : "UNAVAILABLE";
    return Response.json(
      { ok: false, code },
      { headers, status: code === "UNAUTHENTICATED" ? 401 : code === "FORBIDDEN" ? 403 : 503 },
    );
  }
}
