import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import type { ProvisioningPurpose } from "@/application/interfaces/account-provisioning-repository";
import {
  AuthorizationError,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import { parseGridQuery } from "@/application/validation/grid-query";
import {
  accountAdminGridSchema,
  accountIdSchema,
  provisioningAdminSchemas,
  type ProvisioningAdminAction,
} from "@/application/validation/provisioning";
import {
  authenticationCookies,
  challengeCookie,
  clearAuthenticationCookies,
  writeAuthenticationCookie,
} from "@/server/authentication/cookies";
import { readBoundedJson, validAuthenticationOrigin } from "@/server/authentication/http";
import { createAuthenticationService } from "@/server/composition/authentication";
import { getCredentialAuthentication } from "@/server/composition/session-authentication";
import {
  getApplicationAuthentication,
  getGuardedAdministration,
  getIsolatedProvisioningQueries,
} from "@/server/composition/application-authentication";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";
import { allowsDevelopmentAuthentication } from "@/server/config/authentication";
import { isGuardedAdminAction } from "@/server/composition/guarded-administration";
import { getStaffIdentity } from "@/server/authorization/staff";
import { accountExtensionsEnabled } from "@/server/config/account-extensions";
import { authorizeAssistedActivation } from "@/application/services/assisted-activation";
import { readAccountExtension } from "./account-extension-reads";

const status = {
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  INVALID_INPUT: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  UNAVAILABLE: 503,
} as const;
const headers = { "Cache-Control": "private, no-store" };

/** Maps safe provisioning errors to private replies without including request or credential data. */
function failure(code: keyof typeof status) {
  return NextResponse.json({ ok: false, error: { code } }, { headers, status: status[code] });
}

/** Returns only browser-safe operation metadata. */
function success(data: object = {}) {
  return NextResponse.json({ ok: true, data }, { headers });
}

/** Enforces local providers, exact Origin for changes and redacted errors for every UC-005 endpoint. */
async function respond(
  request: NextRequest,
  work: (
    runtime: NonNullable<Awaited<ReturnType<typeof getCredentialAuthentication>>>,
  ) => Promise<Response>,
) {
  const runtime = await getCredentialAuthentication(request.headers.get("host"));
  if (!runtime) {
    return isolatedSqlSelected() && allowsDevelopmentAuthentication(request.headers.get("host"))
      ? failure("UNAVAILABLE")
      : new Response(null, { status: 404, headers });
  }
  if (request.method !== "GET" && !validAuthenticationOrigin(request)) return failure("FORBIDDEN");
  try {
    return await work(runtime);
  } catch (error) {
    return failure(isAuthorizationError(error) ? error.code : "UNAVAILABLE");
  }
}

/** Dispatches only registration and activation workflow steps, keeping proof material in HttpOnly cookies. */
export async function publicProvisioning(request: NextRequest, purpose: string, operation: string) {
  const runtime = await getApplicationAuthentication(request.headers.get("host"));
  if (!runtime) return new Response(null, { status: 404, headers });
  if (!validAuthenticationOrigin(request)) return failure("FORBIDDEN");
  try {
    const { verification, provisioning } = runtime;
    if (purpose !== "registration" && purpose !== "activation") return failure("NOT_FOUND");
    const bindingName = challengeCookie(purpose);
    const grantName = authenticationCookies[`${purpose}Grant`];
    const challengeId = request.cookies.get(bindingName)?.value;
    const secure = request.nextUrl.protocol === "https:";
    const body = await readBoundedJson(request);
    if (operation === "request") {
      const result = await verification.request(purpose, body, "loopback");
      if (!result.ok) return failure(result.code);
      const response = success({ resendSeconds: result.resendSeconds });
      clearAuthenticationCookies(response, secure, [grantName]);
      writeAuthenticationCookie(response, bindingName, result.id, result.expiresAt, secure);
      return response;
    }
    if (operation === "verify") {
      const result = await verification.verify(purpose, body, { source: "loopback", challengeId });
      if (!result.ok) return failure(result.code);
      if (!challengeId) return failure("INVALID_CREDENTIALS");
      const response = success();
      writeAuthenticationCookie(response, bindingName, challengeId, result.expiresAt, secure);
      writeAuthenticationCookie(response, grantName, result.token, result.expiresAt, secure);
      return response;
    }
    if (operation === "complete") {
      await provisioning.complete(purpose as ProvisioningPurpose, body, {
        challengeId,
        token: request.cookies.get(grantName)?.value,
      });
      const response = success({ destination: "/auth/login?switch=1" });
      clearAuthenticationCookies(response, secure, [bindingName, grantName]);
      return response;
    }
    return failure("NOT_FOUND");
  } catch (error) {
    return failure(isAuthorizationError(error) ? error.code : "UNAVAILABLE");
  }
}

/** Executes one current account list, detail or role options read under its own trusted action. */
export async function accountRead(request: NextRequest, operation: string) {
  const read = async (
    provisioningQueries: Awaited<ReturnType<typeof getIsolatedProvisioningQueries>>,
  ) => {
    const identity = await createAuthenticationService().getCurrentIdentity();
    const params = request.nextUrl.searchParams;
    if (operation === "detail") {
      const values = params.getAll("id");
      const id = accountIdSchema.safeParse(values[0]);
      if (values.length !== 1 || [...params.keys()].length !== 1 || !id.success)
        return failure("INVALID_INPUT");
      const account = await provisioningQueries.detail(identity, id.data);
      return success({ ...account, ...(await readAccountExtension(id.data)) });
    }
    if (operation !== "list" && operation !== "roles") return failure("NOT_FOUND");
    const parsed = parseGridQuery(accountAdminGridSchema, params);
    if (!parsed.ok) return failure("INVALID_INPUT");
    const {
      "filter.status": status,
      "filter.classification": classification,
      ...page
    } = parsed.data;
    const query = { ...page, filters: { status, classification } };
    return success(
      operation === "list"
        ? await provisioningQueries.list(identity, query)
        : await provisioningQueries.staffRoleOptions(identity, query),
    );
  };
  if (!isolatedSqlSelected())
    return respond(request, ({ provisioningQueries }) => read(provisioningQueries));
  if (!allowsDevelopmentAuthentication(request.headers.get("host")))
    return new Response(null, { status: 404, headers });
  try {
    return await read(await getIsolatedProvisioningQueries());
  } catch (error) {
    return failure(isAuthorizationError(error) ? error.code : "UNAVAILABLE");
  }
}

/** Dispatches a guarded account mutation, reloading the verified identity inside the transaction. */
export function accountWrite(request: NextRequest, operation: string) {
  if (operation === "account.authorizeAssistedActivation") return writeAssistedActivation(request);
  if (isolatedSqlSelected()) return writeIsolatedAccount(request, operation);
  return respond(request, async ({ provisioningAdmin }) => {
    if (!Object.hasOwn(provisioningAdminSchemas, operation))
      throw new AuthorizationError("NOT_FOUND");
    const body = await readBoundedJson(request);
    return success(
      await provisioningAdmin.execute(
        () => createAuthenticationService().getCurrentIdentity(),
        operation as ProvisioningAdminAction,
        body,
      ),
    );
  });
}

/** Selects the dedicated trusted action and keeps recipient enrollment closed. */
async function writeAssistedActivation(request: NextRequest) {
  if (!accountExtensionsEnabled()) return failure("UNAVAILABLE");
  if (!validAuthenticationOrigin(request)) return failure("FORBIDDEN");
  try {
    const identity = await getStaffIdentity();
    if (!identity) return failure("UNAUTHENTICATED");
    const input = provisioningAdminSchemas["account.authorizeAssistedActivation"].safeParse(
      await readBoundedJson(request),
    );
    if (!input.success) return failure("INVALID_INPUT");
    return await authorizeAssistedActivation(identity, async () =>
      (await getIsolatedProvisioningQueries()).detail(identity, input.data.id),
    );
  } catch (error) {
    return failure(isAuthorizationError(error) ? error.code : "UNAVAILABLE");
  }
}

/** Dispatches the approved account mutations through the restricted Guarded Writer. */
async function writeIsolatedAccount(request: NextRequest, operation: string) {
  if (!Object.hasOwn(provisioningAdminSchemas, operation) || !isGuardedAdminAction(operation))
    return failure("NOT_FOUND");
  if (!validAuthenticationOrigin(request)) return failure("FORBIDDEN");
  try {
    const runtime = await getGuardedAdministration(request.headers.get("host"));
    if (!runtime) return failure("UNAVAILABLE");
    const actor = await runtime.sessions.administrativeBinding(
      request.cookies.get(authenticationCookies.access)?.value,
    );
    return success(
      await runtime.guardedAdministration.execute(actor, operation, await readBoundedJson(request)),
    );
  } catch (error) {
    return failure(isAuthorizationError(error) ? error.code : "UNAVAILABLE");
  }
}
