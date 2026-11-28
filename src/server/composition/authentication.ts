import "server-only";

import type { IAuthenticationService } from "@/application/interfaces/authentication-service";
import type { IJwtTokenService } from "@/application/interfaces/jwt-token-service";
import { developmentAuthenticationService } from "@/infrastructure/authentication/development";
import { loadJoseJwtTokenService } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { readJwtConfiguration, type JwtEnvironment } from "@/server/config/jwt";

const anonymousAuthenticationService: IAuthenticationService = {
  async getCurrentIdentity() {
    return null;
  },
};

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
export function createAuthenticationService(): IAuthenticationService {
  return process.env.NODE_ENV === "development" && process.env.DEV_AUTH_ENABLED === "true"
    ? developmentAuthenticationService
    : anonymousAuthenticationService;
}

export async function createJwtTokenService(
  env: JwtEnvironment = process.env,
): Promise<IJwtTokenService> {
  return loadJoseJwtTokenService(readJwtConfiguration(env));
}
