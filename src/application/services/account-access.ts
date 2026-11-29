import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import { AccountType } from "@/domain/entities/account";

/** Returns whether a classified principal may enter the staff area. */
export function canAccessStaffArea(user: AuthenticatedIdentity["user"]) {
  return (
    user.isActive &&
    user.accountType === AccountType.STAFF &&
    (user.isSuperAdmin ||
      user.roles.some((role) => ["Admin", "Seller", "Accountant"].includes(role)))
  );
}

/** Returns the verified customer scope only for an active customer principal with portal access. */
export function getCustomerScope(user: AuthenticatedIdentity["user"]): number | null {
  return user.isActive &&
    user.accountType === AccountType.CUSTOMER &&
    user.roles.includes("Customer")
    ? (user.customerId ?? null)
    : null;
}
