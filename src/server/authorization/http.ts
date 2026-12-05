import "server-only";

import type { NextRequest } from "next/server";
import type { AuthorizationView } from "@/application/dto/authorization";
import { authorizationViews } from "@/application/services/authorization-queries";
import {
  AuthorizationError,
  isAuthorizationError,
  type AuthorizationFailure,
} from "@/application/services/authorization-service";
import {
  authorizationGridSchema,
  authorizationMutationSchemas,
  type AuthorizationMutation,
} from "@/application/validation/authorization";
import { parseGridQuery } from "@/application/validation/grid-query";
import { readBoundedJson, validAuthenticationOrigin } from "@/server/authentication/http";
import { createAuthenticationService } from "@/server/composition/authentication";
import { getAuthorizationRuntime } from "@/server/composition/authorization";
import { allowsDevelopmentAuthentication } from "@/server/config/authentication";
import {
  getGuardedAdministration,
  getIsolatedAuthorization,
} from "@/server/composition/application-authentication";
import { authenticationCookies } from "@/server/authentication/cookies";
import { isGuardedAdminAction } from "@/server/composition/guarded-administration";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";

const statusCodes: Record<AuthorizationFailure, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  UNAVAILABLE: 503,
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
};
const headers = { "Cache-Control": "private, no-store" };

/** Applies the local-only boundary and provides a redacted, private authorization response. */
async function respond<T>(request: NextRequest, run: () => Promise<T>) {
  if (!allowsDevelopmentAuthentication(request.headers.get("host")))
    return new Response(null, { status: 404, headers });
  try {
    return Response.json({ ok: true, data: await run() }, { headers });
  } catch (error) {
    const code = isAuthorizationError(error) ? error.code : "UNAVAILABLE";
    return Response.json({ ok: false, error: { code } }, { status: statusCodes[code], headers });
  }
}

/** Returns a bounded independently authorized administration projection. */
export function authorizationList(request: NextRequest, view: string) {
  return respond(request, async () => {
    const runtime = await (isolatedSqlSelected()
      ? getIsolatedAuthorization()
      : getAuthorizationRuntime());
    if (!runtime) throw new AuthorizationError("UNAVAILABLE");
    const { queries } = runtime;
    if (!Object.hasOwn(authorizationViews, view)) throw new AuthorizationError("NOT_FOUND");
    const identity = await createAuthenticationService().getCurrentIdentity();
    const parsed = parseGridQuery(authorizationGridSchema, request.nextUrl.searchParams);
    if (!parsed.ok) throw new AuthorizationError("INVALID_INPUT");
    const {
      "filter.status": status,
      "filter.classification": classification,
      "filter.role": role,
      "filter.permission": permission,
      ...query
    } = parsed.data;
    return queries.list(identity, view as AuthorizationView, {
      ...query,
      filters: { status, classification, role, permission },
    });
  });
}

/** Enforces exact origin, bounded JSON and server-owned dispatch for an audited mutation. */
export function authorizationMutation(request: NextRequest, operation: string) {
  return respond(request, async () => {
    if (!Object.hasOwn(authorizationMutationSchemas, operation))
      throw new AuthorizationError("NOT_FOUND");
    if (!validAuthenticationOrigin(request)) throw new AuthorizationError("FORBIDDEN");
    const body = await readBoundedJson(request);
    if (isolatedSqlSelected()) {
      if (!isGuardedAdminAction(operation)) throw new AuthorizationError("FORBIDDEN");
      const runtime = await getGuardedAdministration(request.headers.get("host"));
      if (!runtime) throw new AuthorizationError("UNAVAILABLE");
      const actor = await runtime.sessions.administrativeBinding(
        request.cookies.get(authenticationCookies.access)?.value,
      );
      return runtime.guardedAdministration.execute(actor, operation, body);
    }
    const runtime = await getAuthorizationRuntime();
    if (!runtime) throw new AuthorizationError("UNAVAILABLE");
    return runtime.administration.execute(
      () => createAuthenticationService().getCurrentIdentity(),
      operation as AuthorizationMutation,
      body,
    );
  });
}
