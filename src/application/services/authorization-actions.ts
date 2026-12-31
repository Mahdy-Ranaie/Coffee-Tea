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
  "catalog.management.read": ["catalog.management.read", staff],
  "catalog.prices.list.read": ["catalog.prices.list.read", staff],
  "catalog.prices.customer.read": ["catalog.prices.customer.read", staff],
  "catalog.categories.create": ["catalog.categories.create", staff],
  "catalog.categories.update": ["catalog.categories.update", staff],
  "catalog.categories.move": ["catalog.categories.move", staff],
  "catalog.units.create": ["catalog.units.create", staff],
  "catalog.units.update": ["catalog.units.update", staff],
  "catalog.units.remove": ["catalog.units.remove", staff],
  "catalog.products.create": ["catalog.products.create", staff],
  "catalog.products.update": ["catalog.products.update", staff],
  "catalog.products.publish": ["catalog.products.publish", staff],
  "catalog.products.archive": ["catalog.products.archive", staff],
  "catalog.products.restore": ["catalog.products.restore", staff],
  "catalog.variants.update": ["catalog.variants.update", staff],
  "catalog.variants.create": ["catalog.variants.create", staff],
  "catalog.variants.units.update": ["catalog.variants.units.update", staff],
  "catalog.variants.archive": ["catalog.variants.archive", staff],
  "catalog.variants.restore": ["catalog.variants.restore", staff],
  "catalog.prices.create": ["catalog.prices.create", staff],
  "catalog.prices.update": ["catalog.prices.update", staff],
  "catalog.prices.remove": ["catalog.prices.remove", staff],
  "catalog.suppliers.read": ["catalog.suppliers.read", staff],
  "catalog.suppliers.create": ["catalog.suppliers.create", staff],
  "catalog.suppliers.update": ["catalog.suppliers.update", staff],
  "catalog.suppliers.archive": ["catalog.suppliers.archive", staff],
  "catalog.suppliers.restore": ["catalog.suppliers.restore", staff],
  "inventory.stock.read": ["inventory.stock.read", staff],
  "inventory.stock.read.all": ["inventory.stock.read.all", staff],
  "inventory.cost.read": ["inventory.cost.read", staff],
  "inventory.movements.read": ["inventory.movements.read", staff],
  "inventory.batches.create": ["inventory.batches.create", staff],
  "inventory.suppliers.lookup": ["inventory.suppliers.lookup", staff],
  "inventory.adjustments.create": ["inventory.adjustments.create", staff],
  "customers.read": ["customers.read", staff],
  "customers.create": ["customers.create", staff],
  "customers.update": ["customers.update", staff],
} as const);

/** Live management actions excluded from the fixture registry until separately deployed. */
export const catalogManagementActions: ReadonlySet<AuthorizationAction> = new Set([
  "catalog.management.read",
  "catalog.prices.list.read",
  "catalog.prices.customer.read",
  "catalog.categories.create",
  "catalog.categories.update",
  "catalog.categories.move",
  "catalog.units.create",
  "catalog.units.update",
  "catalog.units.remove",
  "catalog.products.create",
  "catalog.products.update",
  "catalog.products.publish",
  "catalog.products.archive",
  "catalog.products.restore",
  "catalog.variants.update",
  "catalog.variants.create",
  "catalog.variants.units.update",
  "catalog.variants.archive",
  "catalog.variants.restore",
  "catalog.prices.create",
  "catalog.prices.update",
  "catalog.prices.remove",
  "catalog.suppliers.read",
  "catalog.suppliers.create",
  "catalog.suppliers.update",
  "catalog.suppliers.archive",
  "catalog.suppliers.restore",
  "inventory.stock.read",
  "inventory.stock.read.all",
  "inventory.cost.read",
  "inventory.movements.read",
  "inventory.batches.create",
  "inventory.suppliers.lookup",
  "inventory.adjustments.create",
  "customers.read",
  "customers.create",
  "customers.update",
]);

/** Separately gated registry additions may be absent until deployed. Absence grants no action. */
export const additiveAuthorizationActions: ReadonlySet<AuthorizationAction> = new Set([
  "account.restorePendingActivation",
  "account.authorizeAssistedActivation",
  ...catalogManagementActions,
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
