import type { NextRequest } from "next/server";
import {
  AuthorizationError,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import { requireInventoryOpening } from "@/application/services/inventory-opening";
import {
  inventoryOpeningBytes,
  inventoryOpeningSchema,
} from "@/application/validation/inventory-opening";
import { validationFields } from "@/application/validation/errors";
import { inventoryReadConfigured } from "@/server/composition/inventory";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { getGuardedAdministration } from "@/server/composition/application-authentication";
import { readBoundedJson, validAuthenticationOrigin } from "@/server/authentication/http";
import { authenticationCookies } from "@/server/authentication/cookies";
const headers = { "Cache-Control": "private, no-store" };
/** Registers one explicitly verified opening observation or full-count attestation. Actual registration requires deployed registry, restricted configuration and guarded authority. */
export async function POST(request: NextRequest) {
  try {
    if (!inventoryReadConfigured()) throw new AuthorizationError("UNAVAILABLE");
    if (request.nextUrl.searchParams.size) throw new AuthorizationError("INVALID_INPUT");
    if (!validAuthenticationOrigin(request)) throw new AuthorizationError("FORBIDDEN");
    const actor = await currentAuthorization(await getCurrentIdentity());
    requireInventoryOpening(actor);
    const data = inventoryOpeningSchema.safeParse(
      await readBoundedJson(request, inventoryOpeningBytes),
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
    const result = await runtime.guardedAdministration.executeInventoryOpening(binding, data.data);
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
