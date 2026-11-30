import type { AccountType } from "@/domain/entities/account";
import type { AuthorizationAuditState } from "@/domain/entities/authorization";
import type { GridRequest } from "@/types/data-grid";
import type { authorizationSorts } from "@/application/validation/authorization";

/** Read-only administration views served by the protected grid endpoint. */
export type AuthorizationView =
  "roles" | "permissions" | "accounts" | "user-roles" | "role-permissions" | "actions" | "audit";

/** Server-filtered scope for administrative directory and audit queries. */
export type AuthorizationFilters = {
  status: "active" | "inactive";
  classification: "STAFF" | "CUSTOMER";
  role: string;
  permission: string;
};

/** Supported sort keys and bounds shared by each administration grid. */
export type AuthorizationQuery = GridRequest<
  (typeof authorizationSorts)[number],
  AuthorizationFilters
>;

/** Browser-safe administration row. Fields are projected only for the authorized view. */
export type AuthorizationRow = {
  id: number | string;
  code: string;
  label: string;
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
};
