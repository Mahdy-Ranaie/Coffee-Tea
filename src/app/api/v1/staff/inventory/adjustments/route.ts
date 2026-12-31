import type { NextRequest } from "next/server";
import {
  AuthorizationError,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import { requireInventoryAdjustment } from "@/application/services/inventory-adjustment";
import {
  inventoryAdjustmentBytes,
  inventoryAdjustmentSchema,
} from "@/application/validation/inventory-adjustment";
import { validationFields } from "@/application/validation/errors";
import { inventoryReadConfigured } from "@/server/composition/inventory";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { getGuardedAdministration } from "@/server/composition/application-authentication";
import { readBoundedJson, validAuthenticationOrigin } from "@/server/authentication/http";
import { authenticationCookies } from "@/server/authentication/cookies";
const headers = { "Cache-Control": "private, no-store" };
/** Registers one confirmed stock correction on an existing batch/location. Actual writes require deployed registry, restricted configuration and current independent guarded authority. */
export async function POST(request: NextRequest) {
  try {
    if (!inventoryReadConfigured()) throw new AuthorizationError("UNAVAILABLE");
    if (request.nextUrl.searchParams.size) throw new AuthorizationError("INVALID_INPUT");
    if (!validAuthenticationOrigin(request)) throw new AuthorizationError("FORBIDDEN");
    const actor = await currentAuthorization(await getCurrentIdentity());
    requireInventoryAdjustment(actor);
    const data = inventoryAdjustmentSchema.safeParse(
      await readBoundedJson(request, inventoryAdjustmentBytes),
    );
    if (!data.success)
      return Response.json(
        { ok: false, code: "invalid", fields: validationFields(data.error) },
        { headers, status: 400 },
      );
    const runtime = await getGuardedAdministration(request.headers.get("host"));
    if (!runtime) throw new AuthorizationError("UNAVAILABLE");
    const binding = await runtime.sessions.administrativeBinding(
      request.cookies.get(authenticationCookies.access)?.value,
    );
    const result = await runtime.guardedAdministration.executeInventoryAdjustment(
      binding,
      data.data,
    );
    return Response.json({ ok: true, data: result }, { headers, status: 201 });
  } catch (error) {
    const code = isAuthorizationError(error) ? error.code : "UNAVAILABLE";
    const statuses = {
      UNAUTHENTICATED: 401,
      FORBIDDEN: 403,
      UNAVAILABLE: 503,
      INVALID_INPUT: 400,
      NOT_FOUND: 404,
      CONFLICT: 409,
    };
    return Response.json({ ok: false, code }, { headers, status: statuses[code] });
  }
}
