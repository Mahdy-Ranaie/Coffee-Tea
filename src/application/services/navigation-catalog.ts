import { authorizationActions, type AuthorizationAction } from "./authorization-actions";
import { orderCommands } from "@/application/dto/orders";
import { superAdminNavigationRoleCode } from "@/domain/entities/account";

/** Approved application areas are kept distinct even when they share a page. */
export type NavigationArea = "staff" | "customer";

/** Source binding for a menu, group, or contextual action. */
export type NavigationBinding = {
  area: NavigationArea;
  kind: "GROUP" | "MENU" | "ACTION";
  parent: string | null;
  route: string | null;
  action: AuthorizationAction | null;
};

/** Approved source catalog. Persisted assignments and verification precede cutover. */
export const navigationCatalog: Readonly<Record<string, NavigationBinding>> = Object.freeze({
  "staff.dashboard": {
    area: "staff",
    kind: "MENU",
    parent: null,
    route: "/staff/dashboard",
    action: "staff.dashboard",
  },
  "staff.orders.own": {
    area: "staff",
    kind: "MENU",
    parent: null,
    route: "/staff/orders",
    action: "order.list",
  },
  "staff.orders.manage": {
    area: "staff",
    kind: "MENU",
    parent: null,
    route: "/staff/admin/orders",
    action: "order.manageList",
  },
  "staff.settings": { area: "staff", kind: "GROUP", parent: null, route: null, action: null },
  "staff.settings.roles": {
    area: "staff",
    kind: "MENU",
    parent: "staff.settings",
    route: "/staff/settings/roles",
    action: "role.list",
  },
  "staff.settings.permissions": {
    area: "staff",
    kind: "MENU",
    parent: "staff.settings",
    route: "/staff/settings/permissions",
    action: "permission.list",
  },
  "staff.settings.assignments": {
    area: "staff",
    kind: "MENU",
    parent: "staff.settings",
    route: "/staff/settings/assignments",
    action: "assignment.list",
  },
  "staff.settings.actions": {
    area: "staff",
    kind: "MENU",
    parent: "staff.settings",
    route: "/staff/settings/actions",
    action: "action.list",
  },
  "staff.settings.audit": {
    area: "staff",
    kind: "MENU",
    parent: "staff.settings",
    route: "/staff/settings/audit",
    action: "audit.list",
  },
  "staff.accounts": {
    area: "staff",
    kind: "MENU",
    parent: null,
    route: "/staff/settings/accounts",
    action: "account.list",
  },
  "staff.accounts.activateAssisted": {
    area: "staff",
    kind: "ACTION",
    parent: null,
    route: null,
    action: "account.authorizeAssistedActivation",
  },
  "staff.profile": {
    area: "staff",
    kind: "MENU",
    parent: null,
    route: "/account/profile",
    action: "staff.enter",
  },
  "customer.dashboard": {
    area: "customer",
    kind: "MENU",
    parent: null,
    route: "/customer/dashboard",
    action: "customer.dashboard",
  },
  "customer.profile": {
    area: "customer",
    kind: "MENU",
    parent: null,
    route: "/account/profile",
    action: "customer.dashboard",
  },
});

/** A source-owned REST endpoint binding. Metadata is never used to authorize a request. */
export type RestEndpointBinding = {
  entryKey: string;
  routeTemplate: string;
  method: "POST";
  operation?: string;
  action: AuthorizationAction;
};

/** Reuses ACC entry keys and distinguishes operations dispatched on a shared order URL. */
export const navigationRestEndpoints: readonly RestEndpointBinding[] = [
  {
    entryKey: "acc-ext.assisted.post",
    routeTemplate: "/api/v1/staff/accounts/account.authorizeAssistedActivation",
    method: "POST",
    action: "account.authorizeAssistedActivation",
  },
  {
    entryKey: "acc-ext.restore.post",
    routeTemplate: "/api/v1/staff/accounts/account.restorePendingActivation",
    method: "POST",
    action: "account.restorePendingActivation",
  },
  ...orderCommands.map((operation) => ({
    entryKey: `orders.${operation}.post`,
    routeTemplate: "/api/v1/staff/orders/[id]",
    method: "POST" as const,
    operation,
    action: `order.${operation}` as const,
  })),
];

/** Validates canonical REST tuples and the existing unique entry-key contract before synchronization. */
export function validateNavigationEndpoints(entries: readonly RestEndpointBinding[]): void {
  const keys = new Set<string>();
  const tuples = new Set<string>();
  for (const { entryKey, routeTemplate, method, operation, action } of entries) {
    const route = routeTemplate.replace(/\[[A-Za-z][A-Za-z0-9_]*\]/g, "[]");
    const tuple = JSON.stringify([method, route, operation ?? null]);
    if (
      !/^[a-z][a-z0-9.-]{0,149}$/.test(entryKey) ||
      !/^\/api\/v1(?:\/(?:[A-Za-z0-9._-]+|\[[A-Za-z][A-Za-z0-9_]*\]))+$/.test(routeTemplate) ||
      routeTemplate.length > 300 ||
      method !== "POST" ||
      (operation !== undefined && !/^[a-z][A-Za-z0-9]*$/.test(operation)) ||
      !Object.hasOwn(authorizationActions, action) ||
      keys.has(entryKey) ||
      tuples.has(tuple)
    )
      throw new Error("Invalid or duplicate navigation endpoint binding.");
    keys.add(entryKey);
    tuples.add(tuple);
  }
}

/** Source label keys for approved navigation entries. */
export const menuLabelKeys = {
  "staff.dashboard": "dashboard",
  "staff.orders.own": "myOrders",
  "staff.orders.manage": "adminOrders",
  "staff.settings": "settings",
  "staff.settings.roles": "roles",
  "staff.settings.permissions": "permissions",
  "staff.settings.assignments": "assignments",
  "staff.settings.actions": "actions",
  "staff.settings.audit": "audit",
  "staff.accounts": "manageAccounts",
  "staff.accounts.activateAssisted": "assisted",
  "staff.profile": "myProfile",
  "customer.dashboard": "customerDashboard",
  "customer.profile": "myProfile",
} as const satisfies Readonly<Record<string, string>>;

/** Builds the approved catalog by stable codes. Writes and target-specific membership are separate. */
export function prepareNavigationMaterialization() {
  validateNavigationEndpoints(navigationRestEndpoints);
  const menus = Object.entries(navigationCatalog).map(([code, binding], index) => {
    const labelKey = menuLabelKeys[code as keyof typeof menuLabelKeys];
    if (!labelKey) throw new Error("Missing navigation label key.");
    return {
      code,
      area: binding.area,
      menuTypeCode: binding.kind,
      parentCode: binding.parent,
      actionCode: binding.action,
      labelKey,
      routeKey: binding.route === null ? null : code,
      sortOrder: code === "staff.accounts.activateAssisted" ? 10 : (index + 1) * 10,
    };
  });
  const roleMenus = menus.flatMap(({ code, area, menuTypeCode }) => {
    if (menuTypeCode === "GROUP") return [];
    const roles = area === "customer" ? ["Customer"] : [superAdminNavigationRoleCode];
    if (code === "staff.dashboard" || code === "staff.profile")
      roles.push("Admin", "Seller", "Accountant");
    if (code === "staff.orders.own") roles.push("Seller");
    if (code === "staff.orders.manage" || code === "staff.accounts.activateAssisted")
      roles.push("Admin");
    return roles.map((roleCode) => ({ roleCode, menuCode: code }));
  });
  return {
    menus,
    roleMenus,
    endpoints: navigationRestEndpoints,
  };
}
