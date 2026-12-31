import { menuLabelKeys } from "@/application/services/navigation-catalog";
import type { NavigationItem } from "@/application/services/role-navigation";
import { getAuthorizationLabels } from "@/features/authorization/messages";
import { getOrderMessages } from "@/features/orders/messages";
import { getProvisioningLabels } from "@/features/provisioning/messages";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import { CompactNavigation } from "./compact-navigation";
import type { NavigationLink } from "./navigation-items";

/** Resolves interface labels for the server-validated menus without exposing action metadata. */
export function localizedRoleNavigation(
  items: readonly NavigationItem[],
  locale: Locale,
): NavigationLink[] {
  const messages = getMessages(locale);
  const orders = getOrderMessages(locale);
  const authorization = getAuthorizationLabels(locale);
  const labels = {
    dashboard: orders.dashboard,
    myOrders: orders.myOrders,
    adminOrders: orders.adminOrders,
    settings: authorization.settings,
    roles: authorization.roles,
    permissions: authorization.permissions,
    assignments: authorization.assignments,
    actions: authorization.actions,
    audit: authorization.audit,
    manageAccounts: getProvisioningLabels(locale).manageAccounts,
    myProfile: messages.myProfile,
    customerDashboard: messages.customerDashboard,
  };
  const labelKeys: Readonly<Record<string, keyof typeof labels | "assisted" | undefined>> =
    menuLabelKeys;
  return items.flatMap(({ code, href, children }): NavigationLink[] => {
    const key = Object.hasOwn(labelKeys, code) ? labelKeys[code] : undefined;
    if (!key || key === "assisted") return [];
    if (href) return [{ id: code, label: labels[key], href }];
    const links = localizedRoleNavigation(children, locale);
    return links.length ? [{ id: code, label: labels[key], children: links }] : [];
  });
}

/** Renders localized role-derived links with the common navigation layout. */
export function RoleNavigation({
  items,
  locale,
  label,
}: {
  items: readonly NavigationItem[];
  locale: Locale;
  label: string;
}) {
  return <CompactNavigation items={localizedRoleNavigation(items, locale)} label={label} />;
}
