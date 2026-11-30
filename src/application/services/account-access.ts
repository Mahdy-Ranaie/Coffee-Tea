import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import { AccountType } from "@/domain/entities/account";

/** Returns whether a classified account is eligible for development authentication. */
export function canAuthenticateAccount(user: AuthenticatedIdentity["user"]) {
  return (
    user.isActive && (user.accountType === AccountType.STAFF || getCustomerScope(user) !== null)
  );
}

/** Returns the verified ownership association for an active customer. Portal grants are checked separately. */
export function getCustomerScope(user: AuthenticatedIdentity["user"]): number | null {
  return user.isActive && user.accountType === AccountType.CUSTOMER
    ? (user.customerId ?? null)
    : null;
}
