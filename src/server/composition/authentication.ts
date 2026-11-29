import "server-only";

import { cookies, headers } from "next/headers";
import type { IAuthenticationService } from "@/application/interfaces/authentication-service";
import type { IJwtTokenService } from "@/application/interfaces/jwt-token-service";
import {
  createDevelopmentAuthenticationService,
  developmentSessionCookie,
  listDevelopmentIdentities,
} from "@/infrastructure/authentication/development";
import { createAccountReader } from "@/server/composition/accounts";
import { loadJoseJwtTokenService } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { readJwtConfiguration, type JwtEnvironment } from "@/server/config/jwt";

const anonymousAuthenticationService: IAuthenticationService = {
  async getCurrentIdentity() {
    return null;
  },
};

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Allows temporary authentication on explicit development requests to a loopback host. */
export function allowsDevelopmentAuthentication(host: string | null) {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.DEV_AUTH_ENABLED === "true" &&
    host !== null &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host)
  );
}

/** Reports whether the current request can use the local selector. */
export async function hasDevelopmentAuthentication() {
  if (process.env.NODE_ENV !== "development" || process.env.DEV_AUTH_ENABLED !== "true")
    return false;
  return allowsDevelopmentAuthentication((await headers()).get("host"));
}

/** Resolves the selectable local identities only for development requests to loopback. */
export async function getDevelopmentIdentities() {
  return (await hasDevelopmentAuthentication())
    ? listDevelopmentIdentities(createAccountReader())
    : [];
}

/** Binds the browser session provider only for explicitly enabled local development. */
export function createAuthenticationService(): IAuthenticationService {
  return {
    async getCurrentIdentity() {
      if (!(await hasDevelopmentAuthentication()))
        return anonymousAuthenticationService.getCurrentIdentity();
      return createDevelopmentAuthenticationService(
        createAccountReader(),
        async () => (await cookies()).get(developmentSessionCookie)?.value,
      ).getCurrentIdentity();
    },
  };
}

/** Builds the access-token adapter from trusted environment configuration. */
export async function createJwtTokenService(
  env: JwtEnvironment = process.env,
): Promise<IJwtTokenService> {
  return loadJoseJwtTokenService(readJwtConfiguration(env));
}
