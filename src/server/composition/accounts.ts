import "server-only";

import { getAuthorizationRuntime } from "./authorization";
import { getIsolatedAuthorization } from "./application-authentication";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Reads current accounts and flags from the same mutable authority store used for protected actions. */
export async function readCurrentAccounts() {
  if (isolatedSqlSelected()) {
    const authority = await getIsolatedAuthorization();
    return authority.directory.classify(await authority.reader.read(undefined, false));
  }
  const runtime = await getAuthorizationRuntime();
  if (!runtime) return [];
  const snapshot = await runtime.repository.read();
  return runtime.directory.classify(snapshot);
}
