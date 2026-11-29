import "server-only";

import { join } from "node:path";
import { AccountClassificationService } from "@/application/services/account-classification-service";
import {
  JsonAccountTypeRepository,
  readAccountDirectory,
} from "@/infrastructure/persistence/repositories/json/account-repositories";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Creates a classified account reader shared by the local auth and order composition roots. */
export function createAccountReader(root = join(process.cwd(), "data", "mock")) {
  const classification = new AccountClassificationService(new JsonAccountTypeRepository(root));
  return async () => {
    const { accounts, availableRoles } = await readAccountDirectory(root);
    return classification.resolveUsers(accounts, availableRoles);
  };
}
