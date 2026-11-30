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
import { authenticationCookies } from "@/server/authentication/cookies";
import {
  allowsDevelopmentAuthentication,
  developmentAuthenticationEnabled,
} from "@/server/config/authentication";
import { getCredentialAuthentication } from "./session-authentication";

export { allowsDevelopmentAuthentication };

/** Reports whether the current request can use the local selector. */
export async function hasDevelopmentAuthentication() {
  if (!developmentAuthenticationEnabled()) return false;
  return allowsDevelopmentAuthentication((await headers()).get("host"));
}

/** Resolves the selectable local identities only for development requests to loopback. */
export async function getDevelopmentIdentities() {
  return (await hasDevelopmentAuthentication())
    ? listDevelopmentIdentities(createAccountReader())
    : [];
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Selects the configured identity provider. A presented credential session must verify on its own. */
export function createAuthenticationService(): IAuthenticationService {
  return {
    async getCurrentIdentity() {
      if (!developmentAuthenticationEnabled()) return null;
      const host = (await headers()).get("host");
      if (!allowsDevelopmentAuthentication(host)) return null;
      const store = await cookies();
      const access = store.get(authenticationCookies.access)?.value;
      const refresh = store.get(authenticationCookies.refresh)?.value;
      if (access || refresh) {
        const runtime = await getCredentialAuthentication(host);
        return runtime ? runtime.sessions.resolve(access) : null;
      }
      return createDevelopmentAuthenticationService(
        createAccountReader(),
        async () => store.get(developmentSessionCookie)?.value,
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
