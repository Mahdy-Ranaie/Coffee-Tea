import type { AccountType } from "@/domain/entities/account";
import type { LocalizedTitles } from "@/lib/localized-title";

/** The only account and customer fields allowed in the personal profile. */
export type OwnProfile = {
  name: string;
  verifiedMobile: string | null;
  accountType: AccountType;
  classificationTitles?: LocalizedTitles;
  customer: { name: string; code: string } | null;
};

/** Read-only projection of an eligible account identified by the trusted server session. */
export interface IProfileRepository {
  /**
   * Reads the current account and rechecks its classification and customer association.
   * Returns null if the account or expected association is no longer eligible.
   */
  readOwnProfile(
    accountId: number,
    accountType: AccountType,
    customerId: number | null,
  ): Promise<OwnProfile | null>;
}
