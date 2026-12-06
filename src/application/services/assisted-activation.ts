import type { AuthorizationContext } from "./authorization-service";
import { AuthorizationError } from "./authorization-service";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import type { AccountAdminRow } from "@/application/dto/provisioning";

/** Checks the actor's current staff, assisted-activation and provisioning authority. */
export function canAuthorizeAssistedActivation(actor: AuthorizationContext): boolean {
  return (
    actor.user.accountType === AccountType.STAFF &&
    actor.actions.has("staff.enter") &&
    actor.actions.has("account.authorizeAssistedActivation") &&
    actor.actions.has("account.provisionStaff") &&
    (actor.user.isSuperAdmin || actor.user.roles.includes("Admin"))
  );
}

/**
 * Authorizes the dedicated assisted-activation entry point for pending staff.
 * Fails closed until independent recipient identification and private password handoff are approved.
 * This operation issues no proof, creates no credential and changes no account state.
 */
export async function authorizeAssistedActivation(
  actor: AuthorizationContext,
  readTarget: () => Promise<AccountAdminRow>,
): Promise<never> {
  if (!canAuthorizeAssistedActivation(actor)) throw new AuthorizationError("FORBIDDEN");
  const target = await readTarget();
  if (
    target.id === actor.user.id ||
    target.isSuperAdmin ||
    target.classification !== AccountType.STAFF
  )
    throw new AuthorizationError("FORBIDDEN");
  if (target.status !== AccountStatus.PENDING_ACTIVATION) throw new AuthorizationError("CONFLICT");
  throw new AuthorizationError("UNAVAILABLE");
}
