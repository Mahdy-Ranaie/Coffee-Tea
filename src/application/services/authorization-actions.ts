import { AccountType } from "@/domain/entities/account";

const staff = AccountType.STAFF;
const customer = AccountType.CUSTOMER;

/** Source-controlled list of executable protected operations and their required grants. */
export const authorizationActions = Object.freeze({
  "staff.enter": ["staff.access", staff],
  "staff.dashboard": ["dashboard.view", staff],
  "customer.dashboard": ["customer.profile.view", customer],
  "catalog.select": ["catalog.select", staff],
  "catalog.present": ["catalog.present", staff],
  "order.list": ["orders.viewOwn", staff],
  "order.detail": ["orders.view", staff],
  "order.dashboard": ["orders.viewOwn", staff],
  "order.manageList": ["orders.viewAny", staff],
  "order.filterOptions": ["orders.viewAny", staff],
  "order.editorOptions": ["orders.create", staff],
  "order.quote": ["orders.create", staff],
  "order.create": ["orders.create", staff],
  "order.edit": ["orders.edit", staff],
  "order.accept": ["orders.accept", staff],
  "order.submit": ["orders.submit", staff],
  "order.confirm": ["orders.confirm", staff],
  "order.process": ["orders.process", staff],
  "order.ready": ["orders.ready", staff],
  "order.complete": ["orders.complete", staff],
  "order.cancel": ["orders.cancel", staff],
  "order.invoice": ["orders.invoice.view", staff],
  "role.list": ["roles.view", staff],
  "role.create": ["roles.create", staff],
  "role.update": ["roles.update", staff],
  "role.deactivate": ["roles.deactivate", staff],
  "permission.list": ["permissions.view", staff],
  "permission.create": ["permissions.create", staff],
  "permission.update": ["permissions.update", staff],
  "permission.deactivate": ["permissions.deactivate", staff],
  "assignment.list": ["assignments.view", staff],
  "assignment.accountList": ["assignments.view", staff],
  "assignment.userRoleGrant": ["roles.assign", staff],
  "assignment.userRoleRevoke": ["roles.assign", staff],
  "assignment.rolePermissionList": ["assignments.view", staff],
  "assignment.rolePermissionGrant": ["permissions.assign", staff],
  "assignment.rolePermissionRevoke": ["permissions.assign", staff],
  "action.list": ["actions.view", staff],
  "audit.list": ["authorization.audit.view", staff],
  "account.superAdminUpdate": ["accounts.superAdmin.manage", staff],
  "account.list": ["accounts.view", staff],
  "account.detail": ["accounts.view", staff],
  "account.roleOptions": ["accounts.provisionStaff", staff],
  "account.provisionStaff": ["accounts.provisionStaff", staff],
  "account.provisionCustomer": ["accounts.provisionCustomer", staff],
  "account.update": ["accounts.update", staff],
  "account.deactivate": ["accounts.deactivate", staff],
  "account.reactivate": ["accounts.reactivate", staff],
  "account.renewInvitation": ["accounts.renewInvitation", staff],
  "account.restorePendingActivation": ["accounts.reactivate", staff],
  "account.authorizeAssistedActivation": ["accounts.activateAssisted", staff],
} as const);

/** Account extension mappings can be absent on the pre-deployment database. */
export const additiveAccountActions: ReadonlySet<AuthorizationAction> = new Set([
  "account.restorePendingActivation",
  "account.authorizeAssistedActivation",
]);

/** An executable action identifier selected by trusted server or application code. */
export type AuthorizationAction = keyof typeof authorizationActions;

/** Stable permission code associated with at least one implemented action. */
export type RequiredPermission = (typeof authorizationActions)[AuthorizationAction][0];

/** The flag-management action, reserved to an already verified current Super Admin. */
export const superAdminAction = "account.superAdminUpdate" satisfies AuthorizationAction;

/** Grant administration capabilities reserved to explicit Super Admin delegation. */
export const grantAdministrationPermissions: ReadonlySet<string> = new Set([
  authorizationActions["assignment.userRoleGrant"][0],
  authorizationActions["assignment.rolePermissionGrant"][0],
]);

/** Returns true only for a registered own property of the executable action registry. */
export function isAuthorizationAction(code: string): code is AuthorizationAction {
  return Object.hasOwn(authorizationActions, code);
}

/** Returns implemented actions in source order for initialization and server-side evaluation. */
export function registeredActions(): AuthorizationAction[] {
  return Object.keys(authorizationActions).filter(isAuthorizationAction);
}
