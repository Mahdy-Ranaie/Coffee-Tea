import type { NextRequest } from "next/server";
import {
  AuthorizationError,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import { requireInventoryOpening } from "@/application/services/inventory-opening";
import { parseGridQuery } from "@/application/validation/grid-query";
import { supplierLookupQuery } from "@/application/validation/supplier-management";
import { inventoryReadConfigured } from "@/server/composition/inventory";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { createCatalogManagementReader } from "@/server/composition/catalog-management";
const headers = { "Cache-Control": "private, no-store" };
/** Minimal active Supplier reference projection for authorized opening staff. No contact fields are selected. */
export async function GET(request: NextRequest) {
  try {
    if (!inventoryReadConfigured()) throw new AuthorizationError("UNAVAILABLE");
    const actor = await currentAuthorization(await getCurrentIdentity());
    requireInventoryOpening(actor);
    if (!actor.actions.has("inventory.suppliers.lookup")) throw new AuthorizationError("FORBIDDEN");
    const query = parseGridQuery(supplierLookupQuery, request.nextUrl.searchParams);
    if (!query.ok)
      return Response.json(
        { ok: false, code: "invalid", fields: query.fields },
        { headers, status: 400 },
      );
    return Response.json(
      {
        ok: true,
        data: await (await createCatalogManagementReader(true)).lookupSuppliers(query.data),
      },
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
