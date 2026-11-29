import type { AccountTypeReference } from "@/domain/entities/account";

/** Read-only access to system-owned classification reference data. */
export interface IAccountTypeRepository {
  /** Loads the complete reference set, including inactive rows, for consistency validation. */
  list(): Promise<readonly AccountTypeReference[]>;
}
