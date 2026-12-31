/** @module inventory */
import { AuthorizationError, type AuthorizationContext } from "./authorization-service";
import { requireInventoryRead } from "./inventory-read";
import { inventoryAdjustmentAction } from "@/application/validation/inventory-adjustment";
/**
 * Requires the independent adjustment action and all-location Inventory authority. Throws FORBIDDEN otherwise.
 * @serviceId inv-adjust-001
 */
export function requireInventoryAdjustment(actor: AuthorizationContext) {
  const scope = requireInventoryRead(actor, "allocations");
  if (scope.sellerId !== null || !actor.actions.has(inventoryAdjustmentAction))
    throw new AuthorizationError("FORBIDDEN");
}
