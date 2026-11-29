/** Stable classifications used by application policy and persisted reference data. */
export enum AccountType {
  STAFF = "STAFF",
  CUSTOMER = "CUSTOMER",
}

/** A protected system reference. Its ID is used in foreign keys and its code in policy. */
export interface AccountTypeReference {
  readonly id: number;
  readonly code: AccountType;
  readonly isSystem: true;
  readonly isActive: boolean;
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

/** Assignable role bound to a single account classification by its reference ID. */
export interface Role {
  readonly id: number;
  readonly code: string;
  readonly accountTypeId: number;
  readonly isActive: boolean;
}
