import type { Role, User } from "./account";
import type { LocalizedTitles } from "@/lib/localized-title";

/** Stable permission identity with editable display metadata and retained inactive history. */
export type Permission = {
  readonly id: number;
  readonly code: string;
  readonly label: string;
  readonly description: string;
  readonly isActive: boolean;
  readonly typeCode?: string;
  readonly titles?: LocalizedTitles;
};

/** Existing account-compatible role with editable display metadata. */
export type ManagedRole = Role & { readonly label: string; readonly description: string };

/** Unique historical user-role pair. A null revocation timestamp denotes an active assignment. */
export type UserRole = {
  readonly id: number;
  readonly userId: User["id"];
  readonly roleId: Role["id"];
  readonly assignedAt: string;
  readonly revokedAt: string | null;
};

/** Unique historical role-permission pair. Audit retains earlier assignment cycles. */
export type RolePermission = {
  readonly id: number;
  readonly roleId: Role["id"];
  readonly permissionId: Permission["id"];
  readonly assignedAt: string;
  readonly revokedAt: string | null;
};

/** Materialized binding of a registered executable action to a stable permission. */
export type ActionMapping = {
  readonly code: string;
  readonly permissionId: Permission["id"];
  readonly isActive: boolean;
};

/** Redacted change details. Identity records and secrets never enter authorization audit. */
export type AuthorizationAuditState = Readonly<Record<string, string | number | boolean | null>>;

/** Append-only event for a sensitive administrative decision or controlled synchronization. */
export type AuthorizationAudit = {
  readonly id: number;
  readonly at: string;
  readonly actorId: number | null;
  readonly action: string;
  readonly resourceId: number | null;
  readonly outcome: "applied" | "rejected";
  readonly reason?: string;
  readonly before?: AuthorizationAuditState;
  readonly after?: AuthorizationAuditState;
};
