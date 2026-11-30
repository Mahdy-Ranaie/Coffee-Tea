import "server-only";

import { getAuthorizationRuntime } from "./authorization";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Reads current accounts and flags from the same mutable authority store used for protected actions. */
export async function readCurrentAccounts() {
  const runtime = await getAuthorizationRuntime();
  if (!runtime) return [];
  const snapshot = await runtime.repository.read();
  return runtime.directory.classify(snapshot);
}
