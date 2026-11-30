import "server-only";

import type { NextResponse } from "next/server";
import type { IssuedSession } from "@/application/services/authentication-sessions";
import type { OtpPurpose } from "@/application/interfaces/session-repository";
import { developmentSessionCookie } from "@/infrastructure/authentication/development";

/** Host-only cookies shared by sign-in, recovery, refresh, logout and request identity resolution. */
export const authenticationCookies = {
  access: "pf-access",
  refresh: "pf-refresh",
  recovery: "pf-recovery",
  loginChallenge: "pf-otp-login",
  recoveryChallenge: "pf-otp-recovery",
} as const;

/** Returns the purpose-specific HttpOnly challenge cookie name. */
export function challengeCookie(purpose: OtpPurpose) {
  return purpose === "login"
    ? authenticationCookies.loginChallenge
    : authenticationCookies.recoveryChallenge;
}

/** Adds a host-only cookie with an absolute deadline and a Secure attribute on HTTPS or production. */
export function writeAuthenticationCookie(
  response: NextResponse,
  name: string,
  value: string,
  expiresAt: number,
  https: boolean,
) {
  response.cookies.set(name, value, {
    httpOnly: true,
    secure: https || process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: new Date(expiresAt),
  });
}

/** Replaces browser credentials with those issued for the current session. */
export function writeSessionCookies(
  response: NextResponse,
  session: IssuedSession,
  https: boolean,
) {
  writeAuthenticationCookie(
    response,
    authenticationCookies.access,
    session.accessToken,
    session.accessTokenExpiresAt,
    https,
  );
  writeAuthenticationCookie(
    response,
    authenticationCookies.refresh,
    session.refreshToken,
    session.sessionExpiresAt,
    https,
  );
}

/** Clears selected host-only cookies using the same attributes as the writer. */
export function clearAuthenticationCookies(
  response: NextResponse,
  https: boolean,
  names: readonly string[] = [...Object.values(authenticationCookies), developmentSessionCookie],
) {
  for (const name of names) writeAuthenticationCookie(response, name, "", 0, https);
}
