import { AccountType } from "@/domain/entities/account";
import type { CustomerMasterOperation } from "@/application/validation/customer-master";
import { customerMasterActions } from "@/application/validation/customer-master";
import { AuthorizationError, type AuthorizationContext } from "./authorization-service";

/** Requires independently granted staff Customer management read and, for writes, the current operation grant. Throws FORBIDDEN on denial. */
export function requireCustomerMaster(
  actor: AuthorizationContext,
  operation?: CustomerMasterOperation,
): void {
  if (
    !actor.user.isActive ||
    actor.user.accountType !== AccountType.STAFF ||
    !actor.actions.has("staff.enter") ||
    !actor.actions.has("customers.read") ||
    (operation && !actor.actions.has(customerMasterActions[operation]))
  ) {
    throw new AuthorizationError("FORBIDDEN");
  }
}
