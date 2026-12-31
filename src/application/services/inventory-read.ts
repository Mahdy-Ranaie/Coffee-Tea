import type { InventoryReadView } from "@/application/dto/inventory-read";
import type { InventoryReadScope } from "@/application/interfaces/inventory-reader";
import { AccountType } from "@/domain/entities/account";
import { AuthorizationError, type AuthorizationContext } from "./authorization-service";

/** Requires independent current staff read authority and derives ownership and cost scope from trusted actions. Throws FORBIDDEN on denial. */
export function requireInventoryRead(
  actor: AuthorizationContext,
  view: InventoryReadView,
): InventoryReadScope {
  const action = view === "movements" ? "inventory.movements.read" : "inventory.stock.read";
  if (
    !actor.user.isActive ||
    actor.user.accountType !== AccountType.STAFF ||
    !actor.actions.has("staff.enter") ||
    !actor.actions.has(action)
  ) {
    throw new AuthorizationError("FORBIDDEN");
  }
  const all = actor.actions.has("inventory.stock.read.all");
  return {
    sellerId: all ? null : actor.user.id,
    costs: actor.actions.has("inventory.cost.read"),
    ...(all && actor.actions.has("inventory.adjustments.create") ? { adjustments: true } : {}),
  };
}
