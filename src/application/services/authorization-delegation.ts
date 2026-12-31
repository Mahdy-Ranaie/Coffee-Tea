import type { AuthorizationSnapshot } from "@/application/interfaces/authorization-repository";
import { isSuperAdminNavigationRole } from "@/domain/entities/account";
import {
  authorizationActions,
  grantAdministrationPermissions,
  superAdminAction,
} from "./authorization-actions";
import {
  AuthorizationError,
  effectiveGrants,
  type AuthorizationContext,
} from "./authorization-service";

const protectedPermission = authorizationActions[superAdminAction][0];

/** Blocks delegated changes beyond the actor's current grant scope or affecting their own authority. */
export class AuthorizationDelegation {
  constructor(
    private readonly actor: AuthorizationContext,
    private readonly snapshot: AuthorizationSnapshot,
  ) {}

  /** Requires ordinary permissions to be within the actor's currently effective grant ceiling. */
  requirePermissions(codes: readonly string[], grant = false) {
    if (codes.includes(protectedPermission)) throw new AuthorizationError("FORBIDDEN");
    if (
      !this.actor.user.isSuperAdmin &&
      codes.some(
        (code) =>
          !this.actor.grants.has(code) || (grant && grantAdministrationPermissions.has(code)),
      )
    )
      throw new AuthorizationError("FORBIDDEN");
  }

  /** Protects the actor, Super Admin and other grant administrators against indirect escalation. */
  requireAccount(userId: number) {
    if (this.actor.user.isSuperAdmin) return;
    const current = effectiveGrants(this.snapshot, userId);
    if (
      !current ||
      userId === this.actor.user.id ||
      this.snapshot.accounts.some(({ id, isSuperAdmin }) => id === userId && isSuperAdmin) ||
      [...current].some((code) => grantAdministrationPermissions.has(code))
    )
      throw new AuthorizationError("FORBIDDEN");
  }

  /** Checks all effective grants and assigned users affected by a role-level mutation. */
  requireRole(roleId: number, affectHolders: boolean, grant = false) {
    const role = this.snapshot.roles.find(({ id }) => id === roleId);
    if (role && isSuperAdminNavigationRole(role.code)) throw new AuthorizationError("FORBIDDEN");
    const permissions = this.snapshot.rolePermissions
      .filter((link) => link.roleId === roleId && link.revokedAt === null)
      .map(({ permissionId }) => this.snapshot.permissions.find(({ id }) => id === permissionId));
    if (permissions.some((permission) => !permission)) throw new AuthorizationError("UNAVAILABLE");
    this.requirePermissions(
      permissions.flatMap((permission) => (permission?.isActive ? [permission.code] : [])),
      grant,
    );
    if (affectHolders) {
      for (const link of this.snapshot.userRoles) {
        if (link.roleId === roleId && link.revokedAt === null) this.requireAccount(link.userId);
      }
    }
  }
}
