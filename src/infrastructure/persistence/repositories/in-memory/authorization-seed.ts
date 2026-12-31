import {
  authorizationActions,
  catalogManagementActions,
  registeredActions,
  type RequiredPermission,
} from "@/application/services/authorization-actions";
import type { AuthorizationSnapshot } from "@/application/interfaces/authorization-repository";
import {
  AccountStatus,
  type DirectoryAccount,
  type Role,
  type User,
} from "@/domain/entities/account";
import classification from "../../../../../docs/database/TYPE-CLASSIFICATION-SEED.json";

/** Supports existing isolated User doubles and the canonical lifecycle-aware identity fixtures. */
export type AuthorizationSeedAccount = User &
  Partial<Pick<DirectoryAccount, "status" | "verifiedMobileAt">>;

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Compatibility grants for existing development roles. Delegated administration starts ungranted. */
const staffGrants = ["staff.access", "dashboard.view"] as const;
const defaultGrants: ReadonlyMap<string, readonly RequiredPermission[]> = new Map<
  string,
  readonly RequiredPermission[]
>([
  [
    "Admin",
    [
      ...staffGrants,
      "orders.view",
      "orders.viewAny",
      "orders.confirm",
      "orders.process",
      "orders.ready",
      "orders.complete",
      "orders.cancel",
      "orders.invoice.view",
    ],
  ],
  [
    "Seller",
    [
      ...staffGrants,
      "catalog.select",
      "catalog.present",
      "orders.view",
      "orders.viewOwn",
      "orders.create",
      "orders.edit",
      "orders.accept",
      "orders.submit",
      "orders.cancel",
      "orders.invoice.view",
    ],
  ],
  ["Accountant", staffGrants],
  ["Customer", ["customer.profile.view"]],
]);

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Hydrates existing identities, unique relationships, and the source-controlled action mapping. */
export function createAuthorizationSeed(
  accounts: readonly AuthorizationSeedAccount[],
  existingRoles: readonly Role[],
  at: string,
): AuthorizationSnapshot {
  const roles = existingRoles.map((role) => ({ ...role, label: role.code, description: "" }));
  const actionCodes = registeredActions().filter((action) => !catalogManagementActions.has(action));
  const codes = [...new Set(actionCodes.map((action) => authorizationActions[action][0]))];
  const permissionTypes = new Map(classification.permissions.map(({ code, type }) => [code, type]));
  const permissions = codes.map((code, index) => ({
    id: index + 1,
    code,
    label: code,
    description: "",
    isActive: true,
    typeCode: permissionTypes.get(code),
  }));
  const permissionIds = new Map(permissions.map(({ id, code }) => [code, id]));
  function permissionId(code: RequiredPermission) {
    const id = permissionIds.get(code);
    if (id === undefined) throw new Error("Unregistered development grant.");
    return id;
  }
  const userRoles = accounts
    .flatMap(({ id: userId, roleIds }) => roleIds.map((roleId) => ({ userId, roleId })))
    .map((link, index) => ({ ...link, id: index + 1, assignedAt: at, revokedAt: null }));
  const rolePermissions = roles
    .flatMap(({ id: roleId, code }) =>
      (defaultGrants.get(code) ?? []).map((permission) => ({
        roleId,
        permissionId: permissionId(permission),
      })),
    )
    .map((link, index) => ({ ...link, id: index + 1, assignedAt: at, revokedAt: null }));
  const actions = actionCodes.map((code) => ({
    code,
    permissionId: permissionId(authorizationActions[code][0]),
    isActive: true,
  }));
  return {
    accounts: accounts.map(
      ({
        id,
        name,
        mobile,
        accountTypeId,
        customerId,
        isSuperAdmin,
        isActive,
        status,
        verifiedMobileAt,
      }) => ({
        id,
        name,
        mobile,
        accountTypeId,
        customerId,
        isSuperAdmin,
        status: status ?? (isActive ? AccountStatus.ACTIVE : AccountStatus.INACTIVE),
        verifiedMobileAt,
        origin: "fixture",
      }),
    ),
    roles,
    permissions,
    userRoles,
    rolePermissions,
    actions,
    audit: [
      {
        id: 1,
        at,
        actorId: null,
        action: "registry.synchronize",
        resourceId: null,
        outcome: "applied",
        after: { registered: actions.length },
      },
    ],
  };
}
