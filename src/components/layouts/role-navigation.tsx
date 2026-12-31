import { menuLabelKeys } from "@/application/services/navigation-catalog";
import type { NavigationItem } from "@/application/services/role-navigation";
import { getAuthorizationLabels } from "@/features/authorization/messages";
import { getOrderMessages } from "@/features/orders/messages";
import { getProvisioningLabels } from "@/features/provisioning/messages";
import { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import Link from "next/link";

/** Localized presentation tree supplied by an authorized server layout. */
type NavigationLink = {
  id: string;
  label: string;
} & ({ href: string; children?: never } | { children: readonly NavigationLink[]; href?: never });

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
  const links = localizedRoleNavigation(items, locale);
  if (!links.length) return null;
  return (
    <nav
      aria-label={label}
      className="mb-7 flex flex-wrap gap-x-5 gap-y-2 border-b border-border/60 pb-3 text-sm font-semibold"
    >
      {links.map((item) =>
        item.children ? (
          <div key={item.id} className="flex flex-wrap gap-x-5 gap-y-2">
            <span>{item.label}</span>
            {item.children.map((child) =>
              child.href ? (
                <Link key={child.id} href={child.href} prefetch={false} className="hover:underline">
                  {child.label}
                </Link>
              ) : null,
            )}
          </div>
        ) : (
          <Link key={item.id} href={item.href} prefetch={false} className="hover:underline">
            {item.label}
          </Link>
        ),
      )}
    </nav>
  );
}
