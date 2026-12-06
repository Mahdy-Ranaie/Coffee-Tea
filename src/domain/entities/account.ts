import type { StoredLocalizedTitles } from "@/lib/localized-title";

/** Stable classifications used by application policy and persisted reference data. */
export enum AccountType {
  STAFF = "STAFF",
  CUSTOMER = "CUSTOMER",
}

/** Persisted account lifecycle state. Authentication projects isActive from ACTIVE. */
export enum AccountStatus {
  PENDING_ACTIVATION = "PENDING_ACTIVATION",
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

/** Protected default role for verified customer accounts. */
export const defaultCustomerRoleCode = "Customer";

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
