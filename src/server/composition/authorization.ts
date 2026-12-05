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
import {
  authenticationPolicy,
  developmentAuthenticationEnabled,
} from "@/server/config/authentication";
import { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";
import { orderDataRoot } from "@/server/config/order-data";
import { provisioningPolicy } from "@/server/config/provisioning";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Holds the shared synthetic grant store across Next.js route bundles in this process. */
const localState = globalThis as typeof globalThis & {
  productFlowAuthorization?: ReturnType<typeof initializeAuthorization>;
};

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Loads the trusted local seed, validates protected references and synchronizes executable mappings. */
async function initializeAuthorization() {
  const root = join(process.cwd(), "data", "mock");
  const orderStore = new JsonOrderStore(orderDataRoot(), root);
  const types = new JsonAccountTypeRepository(root);
  const [{ accounts, availableRoles }, customers, historicalIds] = await Promise.all([
    readAccountDirectory(root, types),
    orderStore.readSeedCustomers(),
    orderStore.readHistoricalDirectoryIds(),
  ]);
  const directory = new AuthorizationDirectory(types);
  const at = Date.now();
  const seed = createAuthorizationSeed(accounts, availableRoles, new Date(at).toISOString());
  const classified = await directory.classify(seed);
  if (!hasValidActionMappings(seed) || !classified.some(({ isSuperAdmin }) => isSuperAdmin))
    throw new Error("Invalid development authorization seed.");
  const repository = new MemoryAuthorizationRepository(
    seed,
    customers,
    historicalIds,
    authenticationPolicy.auditLimit,
  );
  const byCustomer = new Map(customers.map((customer) => [customer.id, customer]));
  await repository.transact(at, async (tx) => {
    for (const account of accounts) {
      const customer =
        account.customerId === undefined ? undefined : byCustomer.get(account.customerId);
      if (account.customerId !== undefined && !customer)
        throw new Error("Missing linked synthetic customer.");
      if (account.activationIssuerId === undefined) continue;
      if (customer && (customer.active || customer.mobile !== account.mobile))
        throw new Error("Invalid synthetic pending customer reservation.");
      tx.setInvitation(account.id, {
        accountId: account.id,
        issuedBy: account.activationIssuerId,
        revision: 1,
        expiresAt: at + provisioningPolicy.invitationMs,
        reservedCustomer: customer !== undefined,
      });
    }
  });
  const service = new AuthorizationService(repository, directory);
  return {
    fixtureAccounts: accounts,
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
  if (!developmentAuthenticationEnabled() || isolatedSqlSelected()) return null;
  return (localState.productFlowAuthorization ??= initializeAuthorization());
}
