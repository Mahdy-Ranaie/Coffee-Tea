import "server-only";
import type { NextRequest } from "next/server";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import {
  AuthorizationError,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import { requireCustomerMaster } from "@/application/services/customer-master";
import {
  customerMasterOptionsQuerySchema,
  customerMasterQuerySchema,
  customerMasterRequestBytes,
  customerMasterSchemas,
  type CustomerMasterOperation,
} from "@/application/validation/customer-master";
import { parseGridQuery } from "@/application/validation/grid-query";
import { validationFields } from "@/application/validation/errors";
import { catalogManagementRouteId } from "@/application/validation/catalog-management";
import {
  createCustomerMasterReader,
  customerMasterEnabled,
} from "@/server/composition/customer-master";
import { readBoundedJson, validAuthenticationOrigin } from "@/server/authentication/http";
import { authenticationCookies } from "@/server/authentication/cookies";
import { getGuardedAdministration } from "@/server/composition/application-authentication";

const headers = { "Cache-Control": "private, no-store" };
const statuses = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  UNAVAILABLE: 503,
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
};

/** Redacts failures while preserving stable HTTP status and validation contracts. */
function failure(error: unknown) {
  const code = isAuthorizationError(error) ? error.code : "UNAVAILABLE";
  return Response.json({ ok: false, code }, { status: statuses[code], headers });
}

/** Returns independently authorized bounded management rows or bounded existing association options. */
export async function customerMasterRead(request: NextRequest, options = false) {
  try {
    const actor = await currentAuthorization(await getCurrentIdentity());
    requireCustomerMaster(actor);
    if (!customerMasterEnabled()) throw new AuthorizationError("UNAVAILABLE");
    if (options) {
      const parsed = parseGridQuery(customerMasterOptionsQuerySchema, request.nextUrl.searchParams);
      if (!parsed.ok)
        return Response.json(
          { ok: false, code: "INVALID_INPUT", fields: parsed.fields },
          { status: 400, headers },
        );
      return Response.json(
        { ok: true, data: await (await createCustomerMasterReader()).options(parsed.data) },
        { headers },
      );
    }
    const parsed = parseGridQuery(customerMasterQuerySchema, request.nextUrl.searchParams);
    if (!parsed.ok)
      return Response.json(
        { ok: false, code: "INVALID_INPUT", fields: parsed.fields },
        { status: 400, headers },
      );
    return Response.json(
      { ok: true, data: await (await createCustomerMasterReader()).read(parsed.data) },
      { headers },
    );
  } catch (error) {
    return failure(error);
  }
}

/** Executes a trusted create or update operation with independent current authority, origin, bounded validation and guarded session binding. */
export async function customerMasterWrite(
  request: NextRequest,
  operation: CustomerMasterOperation,
  selection?: string,
) {
  try {
    if (!customerMasterEnabled() || request.nextUrl.searchParams.size)
      throw new AuthorizationError("NOT_FOUND");
    if (!validAuthenticationOrigin(request)) throw new AuthorizationError("FORBIDDEN");
    const actor = await currentAuthorization(await getCurrentIdentity());
    requireCustomerMaster(actor, operation);
    const body = await readBoundedJson(request, customerMasterRequestBytes);
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.hasOwn(body, "id"))
      throw new AuthorizationError("INVALID_INPUT");
    const id = operation === "update" ? catalogManagementRouteId.safeParse(selection) : undefined;
    if (id && !id.success) throw new AuthorizationError("INVALID_INPUT");
    const parsed = customerMasterSchemas[operation].safeParse(id ? { ...body, id: id.data } : body);
    if (!parsed.success)
      return Response.json(
        { ok: false, code: "INVALID_INPUT", fields: validationFields(parsed.error) },
        { status: 400, headers },
      );
    const runtime = await getGuardedAdministration(request.headers.get("host"));
    if (!runtime) throw new AuthorizationError("UNAVAILABLE");
    const binding = await runtime.sessions.administrativeBinding(
      request.cookies.get(authenticationCookies.access)?.value,
    );
    const data = await runtime.guardedAdministration.executeCustomerMaster(
      binding,
      operation,
      parsed.data,
    );
    return Response.json(
      { ok: true, data },
      { status: operation === "create" ? 201 : 200, headers },
    );
  } catch (error) {
    return failure(error);
  }
}
