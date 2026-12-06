import "server-only";

import type { AuthorizationContext } from "@/application/services/authorization-service";
import { canAuthorizeAssistedActivation } from "@/application/services/assisted-activation";
import { getIsolatedRuntimeSql } from "@/server/composition/isolated-sql-server";
import { accountExtensionsEnabled } from "@/server/config/account-extensions";

/** Reads the scoped detail extension after the caller has authorized the same account ID. */
export async function readAccountExtension(id: number) {
  if (!accountExtensionsEnabled()) return undefined;
  const client = await getIsolatedRuntimeSql();
  const [detail] = await client.$queryRaw<{ email: string | null; restoreEligible: boolean }[]>`
    SELECT email, restore_eligible AS restoreEligible FROM guarded.AccountExtensionDetails
    WHERE account_id = ${id};
  `;
  return detail;
}

/** Intersects persisted NAV-001 assignments with independently resolved server actions. */
export async function showsAssistedActivation(actor: AuthorizationContext) {
  if (!accountExtensionsEnabled() || !canAuthorizeAssistedActivation(actor)) return false;
  const client = await getIsolatedRuntimeSql();
  const [assigned] = await client.$queryRaw<{ visible: boolean }[]>`
    SELECT TOP (1) CAST(1 AS bit) AS visible FROM guarded.AssistedActivationMenu
    WHERE user_id = ${actor.user.id};
  `;
  return assigned?.visible === true;
}
