import type { CatalogManagementView } from "@/application/dto/catalog-management";
import type { ManagementPriceScope } from "@/application/interfaces/catalog-management-reader";
import { AccountType } from "@/domain/entities/account";
import { AuthorizationError, type AuthorizationContext } from "./authorization-service";

/** Requires current staff management authority and derives a server-owned price scope. */
export function requireCatalogManagementRead(
  actor: AuthorizationContext,
  view?: CatalogManagementView | "suppliers",
  requestedScope?: Exclude<ManagementPriceScope, "both">,
): ManagementPriceScope {
  if (
    !actor.user.isActive ||
    actor.user.accountType !== AccountType.STAFF ||
    !actor.actions.has("staff.enter") ||
    !actor.actions.has("catalog.management.read")
  )
    throw new AuthorizationError("FORBIDDEN");
  if (view === "suppliers" && !actor.actions.has("catalog.suppliers.read"))
    throw new AuthorizationError("FORBIDDEN");
  if (view !== "prices") return "both";

  const list = actor.actions.has("catalog.prices.list.read");
  const customer = actor.actions.has("catalog.prices.customer.read");
  if (requestedScope === "list" && list) return "list";
  if (requestedScope === "customer" && customer) return "customer";
  if (requestedScope || (!list && !customer)) throw new AuthorizationError("FORBIDDEN");
  return list && customer ? "both" : list ? "list" : "customer";
}
