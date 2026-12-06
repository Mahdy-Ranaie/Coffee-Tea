import type { AccountStatus, AccountType } from "@/domain/entities/account";
import type { accountSorts } from "@/application/validation/provisioning";
import type { GridRequest } from "@/types/data-grid";

/** Allowlisted account status and classification filters. */
export type AccountFilters = { status: AccountStatus; classification: AccountType };

/** Server-paged account directory and role option query. */
export type AccountQuery = GridRequest<(typeof accountSorts)[number], AccountFilters>;

/** Limited administrative view with current labels and invitation deadline. */
export type AccountAdminRow = {
  id: number;
  label: string;
  status: AccountStatus;
  classification: AccountType;
  roles: readonly string[];
  invitationExpiresAt?: number;
  invitationExpired?: boolean;
  reactivationEligible?: boolean;
  email?: string | null;
  restoreEligible?: boolean;
  isSuperAdmin: boolean;
};
