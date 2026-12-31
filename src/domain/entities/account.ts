import type { StoredLocalizedTitles } from "@/lib/localized-title";
import { UserStatus } from "./status";

/** Stable classifications used by application policy and persisted reference data. */
export enum AccountType {
  STAFF = "STAFF",
  CUSTOMER = "CUSTOMER",
}

/** Backward-compatible account codes for API, fixtures and lifecycle contracts. */
export const AccountStatus = Object.freeze({
  PENDING_ACTIVATION: UserStatus.PENDING_ACTIVATION.code,
  ACTIVE: UserStatus.ACTIVE.code,
  INACTIVE: UserStatus.INACTIVE.code,
});

/** Stable string projection of the integer User status. */
export type AccountStatus = UserStatus["code"];

/** Protected default role for verified customer accounts. */
export const defaultCustomerRoleCode = "Customer";

/** Owner-managed presentation role. It grants no business permissions or session eligibility. */
export const superAdminNavigationRoleCode = "SuperAdminNavigation";

/** Recognizes the reserved code regardless of the database or input casing. */
export function isSuperAdminNavigationRole(code: string): boolean {
  return code.trim().toLowerCase() === superAdminNavigationRoleCode.toLowerCase();
}

/** A protected system reference. Its ID is used in foreign keys and its code in policy. */
export interface AccountTypeReference {
  readonly id: number;
  readonly code: AccountType;
  readonly isSystem: true;
  readonly isActive: boolean;
  /** Optional display-only titles. Classification policy uses id and code. */
  readonly titles?: StoredLocalizedTitles;
}

/** Account record whose role assignments and classification are resolved server-side. */
export interface User {
  readonly id: number;
  readonly name: string;
  readonly mobile: string;
  readonly accountTypeId: number;
  /** Existing customer record owned by the account, when linked. */
  readonly customerId?: number;
  readonly roleIds: readonly number[];
  readonly isSuperAdmin: boolean;
  readonly isActive: boolean;
}

/** Current account directory record. Roles and activity are projected for the legacy User contract. */
export type DirectoryAccount = Omit<User, "roleIds" | "isActive"> & {
  readonly status: AccountStatus;
  readonly origin: "fixture" | "provisioned";
  /** Verification recorded on the first successful registration or activation. */
  readonly verifiedMobileAt?: number;
};

/** Assignable role bound to a single account classification by its reference ID. */
export interface Role {
  readonly id: number;
  readonly code: string;
  readonly accountTypeId: number;
  readonly isActive: boolean;
}
