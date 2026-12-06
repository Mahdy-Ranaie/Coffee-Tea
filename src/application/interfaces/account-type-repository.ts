import type { AccountTypeReference } from "@/domain/entities/account";
import type { Locale } from "@/lib/preferences";

/** Read-only access to system-owned classification reference data. */
export interface IAccountTypeRepository {
  /** Loads all references, including inactive rows. A locale opts in to display-only titles. */
  list(locale?: Locale): Promise<readonly AccountTypeReference[]>;
}
