import "server-only";

import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";
import type { IAuthenticationAccounts } from "@/application/interfaces/authentication-security";
import { canAccessStaffArea, getCustomerScope } from "@/application/services/account-access";
import { AuthenticationChallenges } from "@/application/services/authentication-challenges";
import { AuthenticationCredentials } from "@/application/services/authentication-credentials";
import { AuthenticationSessions } from "@/application/services/authentication-sessions";
import { normalizeAuthenticationMobile } from "@/application/validation/authentication";
import { createAuthenticationSecrets } from "@/infrastructure/authentication/authentication-secrets";
import { loadJoseJwtTokenService } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { createLocalOtpMailbox } from "@/infrastructure/authentication/local-otp-mailbox";
import { MemoryAuthenticationRepository } from "@/infrastructure/authentication/memory-authentication-repository";
import {
  allowsDevelopmentAuthentication,
  authenticationPolicy,
  localMailboxName,
} from "@/server/config/authentication";
import { readJwtConfiguration } from "@/server/config/jwt";
import { createAccountReader } from "./accounts";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Local credential dependencies shared across route bundles in one Next.js process. */
const processState = globalThis as typeof globalThis & {
  productFlowCredentialAuthentication?: ReturnType<typeof assembleLocalAuthentication>;
};

/** Uses trusted configuration when present and generates ephemeral local keys otherwise. */
async function localTokenService() {
  const env = process.env;
  if (
    [
      env.JWT_PRIVATE_KEY,
      env.JWT_PUBLIC_KEY,
      env.JWT_ISSUER,
      env.JWT_AUDIENCE,
      env.JWT_ACTIVE_KEY_ID,
    ].some(Boolean)
  ) {
    const config = readJwtConfiguration(env);
    if (config.ttlSeconds !== authenticationPolicy.accessSeconds)
      throw new Error("UC-006 requires the approved JWT_ACCESS_TOKEN_TTL.");
    return loadJoseJwtTokenService(config);
  }
  const keys = await generateKeyPair("RS256", { extractable: true });
  return loadJoseJwtTokenService({
    issuer: "product-flow-local",
    audience: "product-flow-local",
    activeKeyId: "local-ephemeral",
    ttlSeconds: authenticationPolicy.accessSeconds,
    privateKey: await exportPKCS8(keys.privateKey),
    publicKey: await exportSPKI(keys.publicKey),
    previousPublicKeys: {},
  });
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Reuses the account classifier and constructs replaceable process-local credential services. */
async function assembleLocalAuthentication() {
  const read = createAccountReader();
  const eligible = async () =>
    (await read()).filter((user) => canAccessStaffArea(user) || getCustomerScope(user) !== null);
  const accounts: IAuthenticationAccounts = {
    async byMobile(mobile) {
      const matches = (await eligible()).filter(
        (user) => normalizeAuthenticationMobile(user.mobile) === mobile,
      );
      return matches.length === 1 ? matches[0] : undefined;
    },
    async byId(id) {
      return (await eligible()).find((user) => user.id === id);
    },
  };
  const policy = authenticationPolicy;
  const mailbox = localMailboxName.parse(process.env.DEV_AUTH_MAILBOX);
  const repository = new MemoryAuthenticationRepository(policy.auditLimit);
  const secrets = createAuthenticationSecrets(randomBytes(32));
  const [jwt, dummyHash] = await Promise.all([
    localTokenService(),
    secrets.hashPassword(secrets.opaqueToken()),
  ]);
  const delivery = createLocalOtpMailbox(
    join(process.cwd(), "data", "runtime", "auth-otp", mailbox),
  );
  const sessions = new AuthenticationSessions(repository, accounts, secrets, jwt, policy, Date.now);
  const challenges = new AuthenticationChallenges(
    repository,
    accounts,
    secrets,
    delivery,
    policy,
    Date.now,
  );
  const credentials = new AuthenticationCredentials(
    repository,
    accounts,
    secrets,
    challenges,
    sessions,
    policy,
    dummyHash,
    Date.now,
  );
  return { sessions, challenges, credentials };
}

/** Resolves the credential runtime only when both local authentication flags permit the request. */
export async function getCredentialAuthentication(host: string | null) {
  if (!allowsDevelopmentAuthentication(host) || process.env.DEV_CREDENTIAL_AUTH_ENABLED !== "true")
    return null;
  try {
    return await (processState.productFlowCredentialAuthentication ??=
      assembleLocalAuthentication());
  } catch {
    return null;
  }
}
