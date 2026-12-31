import "server-only";

import { NextRequest, NextResponse } from "next/server";
import type { SessionOutcome } from "@/application/services/authentication-sessions";
import {
  otpLoginSchema,
  otpRequestSchema,
  passwordLoginSchema,
} from "@/application/validation/authentication";
import { identityDashboard } from "@/server/authorization/identity";
import { getApplicationAuthentication } from "@/server/composition/application-authentication";
import {
  allowsDevelopmentAuthentication,
  ownPasswordChangeEnabled,
} from "@/server/config/authentication";
import {
  authenticationCookies,
  challengeCookie,
  clearAuthenticationCookies,
  writeAuthenticationCookie,
  writeSessionCookies,
} from "./cookies";

const maximumBodyBytes = 4096;
const authorizationErrors = {
  INVALID_INPUT: 400,
  INVALID_CREDENTIALS: 401,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  RATE_LIMITED: 429,
  UNAVAILABLE: 503,
};

/** Returns a private response envelope without exposing session tokens or account information. */
function success(data: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: true, data }, { headers: { "Cache-Control": "no-store" } });
}

function failure(code: keyof typeof authorizationErrors) {
  return NextResponse.json(
    { ok: false, error: { code } },
    {
      status: authorizationErrors[code],
      headers: { "Cache-Control": "no-store" },
    },
  );
}

/** Requires a recognized host and the exact same Origin for browser authentication mutations. */
export function validAuthenticationOrigin(request: NextRequest) {
  const host = request.headers.get("host");
  return (
    allowsDevelopmentAuthentication(host) &&
    request.headers.get("origin") === request.nextUrl.protocol + "//" + host?.toLowerCase() &&
    request.headers.get("sec-fetch-site") !== "cross-site"
  );
}

/** Reads bounded JSON using a streaming byte limit. Returns undefined for invalid input. */
export async function readBoundedJson(
  request: Request,
  byteLimit = maximumBodyBytes,
): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || !request.body)
    return undefined;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let json = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(json + decoder.decode());
      length += value.byteLength;
      if (length > byteLimit) {
        await reader.cancel();
        return undefined;
      }
      json += decoder.decode(value, { stream: true });
    }
  } catch {
    return undefined;
  } finally {
    reader.releaseLock();
  }
}

/** Sets browser credentials after successful authentication and revokes an earlier browser binding. */
async function completeLogin(
  request: NextRequest,
  session: SessionOutcome,
  runtime: NonNullable<Awaited<ReturnType<typeof getApplicationAuthentication>>>,
) {
  if (!session.ok) return failure(session.code);
  const https = request.nextUrl.protocol === "https:";
  await runtime.sessions.revoke(
    request.cookies.get(authenticationCookies.access)?.value,
    request.cookies.get(authenticationCookies.refresh)?.value,
    "session.revoke",
  );
  const response = success({ destination: identityDashboard(session.user) });
  clearAuthenticationCookies(response, https, [
    authenticationCookies.loginChallenge,
    authenticationCookies.recoveryChallenge,
    authenticationCookies.recovery,
  ]);
  writeSessionCookies(response, session, https);
  return response;
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Enforces the local gate and same-origin POST, then dispatches the versioned authentication workflow. */
export async function handleAuthenticationRequest(request: NextRequest, action: string) {
  const host = request.headers.get("host");
  if (
    !allowsDevelopmentAuthentication(host) ||
    process.env.DEV_CREDENTIAL_AUTH_ENABLED !== "true" ||
    (action === "change-password" && !ownPasswordChangeEnabled())
  )
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!validAuthenticationOrigin(request)) return failure("FORBIDDEN");
  const runtime = await getApplicationAuthentication(host);
  if (!runtime) return failure("UNAVAILABLE");

  try {
    return await performAuthentication(request, action, runtime);
  } catch {
    return failure("UNAVAILABLE");
  }
}

/** Adapts trusted cookies and validated input to application actions without returning secret values. */
async function performAuthentication(
  request: NextRequest,
  action: string,
  runtime: NonNullable<Awaited<ReturnType<typeof getApplicationAuthentication>>>,
) {
  const read = (name: string) => request.cookies.get(name)?.value;
  const https = request.nextUrl.protocol === "https:";
  // The listener is loopback-only. A shared source budget avoids trusting spoofable forwarding headers.
  const source = "loopback";
  if (action === "refresh") {
    const result = await runtime.sessions.rotate(read(authenticationCookies.refresh));
    const response = result.ok
      ? success({ destination: identityDashboard(result.user) })
      : failure(result.code);
    if (result.ok) writeSessionCookies(response, result, https);
    else
      clearAuthenticationCookies(response, https, [
        authenticationCookies.access,
        authenticationCookies.refresh,
      ]);
    return response;
  }
  if (action === "logout") {
    await runtime.sessions.revoke(
      read(authenticationCookies.access),
      read(authenticationCookies.refresh),
    );
    const response = success();
    clearAuthenticationCookies(response, https);
    return response;
  }

  if (action === "change-password") {
    const result = await runtime.credentials.changeOwnPassword(
      read(authenticationCookies.access),
      // Three bounded password fields can exceed 4 KiB when JSON escapes control characters.
      await readBoundedJson(request, 8192),
      { source },
    );
    if (!result.ok) return failure(result.code);
    const response = success();
    clearAuthenticationCookies(response, https, [
      authenticationCookies.access,
      authenticationCookies.refresh,
      authenticationCookies.loginChallenge,
      authenticationCookies.recoveryChallenge,
      authenticationCookies.recovery,
    ]);
    return response;
  }

  const body = await readBoundedJson(request);
  if (action === "password") {
    const input = passwordLoginSchema.safeParse(body);
    return input.success
      ? completeLogin(
          request,
          await runtime.credentials.loginWithPassword(input.data, { source }),
          runtime,
        )
      : failure("INVALID_INPUT");
  }
  if (action === "otp-request" || action === "recovery-request") {
    const input = otpRequestSchema.safeParse(body);
    if (!input.success) return failure("INVALID_INPUT");
    const purpose = action === "otp-request" ? "login" : "recovery";
    const result = await runtime.challenges.request(input.data.mobile, purpose, source);
    if (!result.ok) return failure(result.code);
    const response = success({ resendSeconds: result.resendSeconds });
    writeAuthenticationCookie(
      response,
      challengeCookie(purpose),
      result.id,
      result.expiresAt,
      https,
    );
    return response;
  }
  if (action === "otp" || action === "recovery-verify") {
    const input = otpLoginSchema.safeParse(body);
    if (!input.success) return failure("INVALID_INPUT");
    if (action === "otp") {
      const context = { source, challengeId: read(challengeCookie("login")) };
      return completeLogin(
        request,
        await runtime.credentials.loginWithOtp(input.data, context),
        runtime,
      );
    }
    const context = { source, challengeId: read(challengeCookie("recovery")) };
    const result = await runtime.credentials.verifyRecovery(input.data, context);
    if (!result.ok) return failure(result.code);
    const response = success();
    clearAuthenticationCookies(response, https, [challengeCookie("recovery")]);
    writeAuthenticationCookie(
      response,
      authenticationCookies.recovery,
      result.token,
      result.expiresAt,
      https,
    );
    return response;
  }
  if (action === "reset") {
    const result = await runtime.credentials.resetPassword(
      read(authenticationCookies.recovery),
      body,
    );
    if (!result.ok) return failure(result.code);
    const response = success();
    // Leave unrelated signed-in accounts alone if a browser reaches recovery directly.
    clearAuthenticationCookies(response, https, [authenticationCookies.recovery]);
    return response;
  }
  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
}
