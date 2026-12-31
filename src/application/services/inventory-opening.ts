/** @module inventory */
import { AuthorizationError, type AuthorizationContext } from "./authorization-service";
import { requireInventoryRead } from "./inventory-read";
import { inventoryOpeningAction } from "@/application/validation/inventory-opening";

/**
 * Delegated opening requires a current staff read-all scope plus the trusted independent opening action.
 * @serviceId inv-batch-001
 */
export function requireInventoryOpening(actor: AuthorizationContext) {
  const scope = requireInventoryRead(actor, "batches");
  if (scope.sellerId !== null || !actor.actions.has(inventoryOpeningAction))
    throw new AuthorizationError("FORBIDDEN");
}
