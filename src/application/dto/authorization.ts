import type { AccountType } from "@/domain/entities/account";
import type { AuthorizationAuditState } from "@/domain/entities/authorization";
import type { GridRequest } from "@/types/data-grid";
import type { authorizationSorts } from "@/application/validation/authorization";
import type { LocalizedTitles, StoredLocalizedTitles } from "@/lib/localized-title";

/** Read-only administration views served by the protected grid endpoint. */
export type AuthorizationView =
  "roles" | "permissions" | "accounts" | "user-roles" | "role-permissions" | "actions" | "audit";

/** Independent role-scoped assignment tabs served by the protected grid endpoint. */
export type ScopedAssignmentView = "permission-assignments" | "account-assignments";

/** Includes both role-scoped assignment projections. */
export type AuthorizationGridView = AuthorizationView | ScopedAssignmentView;

/** Server-filtered scope for administrative directory and audit queries. */
export type AuthorizationFilters = {
  status: "active" | "inactive";
  classification: "STAFF" | "CUSTOMER";
  role: string;
  permission: string;
  assignment: "assigned" | "unassigned";
  module: string;
  permissionType: string;
};

/** Supported sort keys and bounds shared by each administration grid. */
export type AuthorizationQuery = GridRequest<
  (typeof authorizationSorts)[number],
  AuthorizationFilters
>;

/** Selected role and the independently authorized counts of its non-revoked assignments. */
export type SelectedRoleDetails = {
  role: AuthorizationRow;
  permissionCount: number | null;
  accountCount: number | null;
};

/** Browser-safe administration row. Fields are projected only for the authorized view. */
export type AuthorizationRow = {
  id: number | string;
  code: string;
  label: string;
  displayLabel?: string;
  /** Exact edit snapshot from the authorized role grid, including cleared values. */
  roleTitles?: StoredLocalizedTitles;
  classificationTitle?: string;
  isActive: boolean;
  classification?: AccountType;
  accountTypeId?: number;
  description?: string;
  userId?: number;
  roleId?: number;
  permissionId?: number;
  isSuperAdmin?: boolean;
  at?: string;
  actorId?: number | null;
  resourceId?: number | null;
  reason?: string;
  before?: AuthorizationAuditState;
  after?: AuthorizationAuditState;
  revokedAt?: string | null;
  assigned?: boolean;
  canChangeAssignment?: boolean;
  permissionType?: string;
  permissionModule?: string;
  permissionTitles?: LocalizedTitles;
};
