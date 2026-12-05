import "server-only";

import { cookies, headers } from "next/headers";
import type { IAuthenticationService } from "@/application/interfaces/authentication-service";
import type { IJwtTokenService } from "@/application/interfaces/jwt-token-service";
import { loadJoseJwtTokenService } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { readJwtConfiguration, type JwtEnvironment } from "@/server/config/jwt";
import { authenticationCookies } from "@/server/authentication/cookies";
import {
  allowsDevelopmentAuthentication,
  developmentAuthenticationEnabled,
} from "@/server/config/authentication";
import { getApplicationAuthentication } from "./application-authentication";

export { allowsDevelopmentAuthentication };

/** Reports whether the current request can use the local credential provider. */
export async function hasDevelopmentAuthentication() {
  if (!developmentAuthenticationEnabled() || process.env.DEV_CREDENTIAL_AUTH_ENABLED !== "true")
    return false;
  return allowsDevelopmentAuthentication((await headers()).get("host"));
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Resolves an identity only from a verified credential session on an eligible local request. */
export function createAuthenticationService(): IAuthenticationService {
  return {
    async getCurrentIdentity() {
      if (!developmentAuthenticationEnabled()) return null;
      const host = (await headers()).get("host");
      if (!allowsDevelopmentAuthentication(host)) return null;
      const access = (await cookies()).get(authenticationCookies.access)?.value;
      if (!access) return null;
      const runtime = await getApplicationAuthentication(host);
      return runtime ? runtime.sessions.resolve(access) : null;
    },
  };
}

/** Builds the access-token adapter from trusted environment configuration. */
export async function createJwtTokenService(
  env: JwtEnvironment = process.env,
): Promise<IJwtTokenService> {
  return loadJoseJwtTokenService(readJwtConfiguration(env));
}
