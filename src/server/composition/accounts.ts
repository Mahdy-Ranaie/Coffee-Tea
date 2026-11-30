import "server-only";

import { join } from "node:path";
import { AccountClassificationService } from "@/application/services/account-classification-service";
import {
  JsonAccountTypeRepository,
  readAccountDirectory,
} from "@/infrastructure/persistence/repositories/json/account-repositories";
import { getAuthorizationRuntime } from "./authorization";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Creates a classified fixture reader for isolated tooling and tests. */
export function createAccountReader(root = join(process.cwd(), "data", "mock")) {
  const classification = new AccountClassificationService(new JsonAccountTypeRepository(root));
  return async () => {
    const { accounts, availableRoles } = await readAccountDirectory(root);
    return classification.resolveUsers(accounts, availableRoles);
  };
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Reads current accounts and flags from the same mutable authority store used for protected actions. */
export async function readCurrentAccounts() {
  const runtime = await getAuthorizationRuntime();
  return runtime ? runtime.directory.classify(await runtime.repository.read()) : [];
}
