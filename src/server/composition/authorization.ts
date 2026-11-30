import "server-only";

import { join } from "node:path";
import { AuthorizationAdministration } from "@/application/services/authorization-administration";
import { AuthorizationDirectory } from "@/application/services/authorization-directory";
import { AuthorizationQueries } from "@/application/services/authorization-queries";
import {
  AuthorizationService,
  hasValidActionMappings,
} from "@/application/services/authorization-service";
import { authorizationGrid } from "@/infrastructure/persistence/repositories/in-memory/authorization-grid";
import { createAuthorizationSeed } from "@/infrastructure/persistence/repositories/in-memory/authorization-seed";
import { MemoryAuthorizationRepository } from "@/infrastructure/persistence/repositories/in-memory/authorization-repository";
import {
  JsonAccountTypeRepository,
  readAccountDirectory,
} from "@/infrastructure/persistence/repositories/json/account-repositories";
import { developmentAuthenticationEnabled } from "@/server/config/authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Holds the shared synthetic grant store across Next.js route bundles in this process. */
const localState = globalThis as typeof globalThis & {
  productFlowAuthorization?: ReturnType<typeof initializeAuthorization>;
};

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Loads the trusted local seed, validates protected references and synchronizes executable mappings. */
async function initializeAuthorization() {
  const root = join(process.cwd(), "data", "mock");
  const { accounts, availableRoles } = await readAccountDirectory(root);
  const types = new JsonAccountTypeRepository(root);
  const directory = new AuthorizationDirectory(types);
  const seed = createAuthorizationSeed(accounts, availableRoles, new Date().toISOString());
  const classified = await directory.classify(seed);
  if (!hasValidActionMappings(seed) || !classified.some(({ isSuperAdmin }) => isSuperAdmin))
    throw new Error("Invalid development authorization seed.");
  const repository = new MemoryAuthorizationRepository(seed);
  const service = new AuthorizationService(repository, directory);
  return {
    directory,
    repository,
    service,
    types,
    administration: new AuthorizationAdministration(repository, service, directory, () =>
      new Date().toISOString(),
    ),
    queries: new AuthorizationQueries(repository, types, service, authorizationGrid),
  };
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Resolves local-only authorization dependencies. Production has no synthetic fallback. */
export async function getAuthorizationRuntime() {
  if (!developmentAuthenticationEnabled()) return null;
  return (localState.productFlowAuthorization ??= initializeAuthorization());
}
