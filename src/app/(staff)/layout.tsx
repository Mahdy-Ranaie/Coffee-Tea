import type { ReactNode } from "react";
import { AreaLayout } from "@/components/layouts/area-layout";
import { localizedRoleNavigation } from "@/components/layouts/role-navigation";
import { CompactNavigation } from "@/components/layouts/compact-navigation";
import { NavigationCoverage } from "@/components/layouts/navigation-coverage";
import type { NavigationLink } from "@/components/layouts/navigation-items";
import { SessionSignOut } from "@/features/authentication/session-sign-out";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { getAuthorizationLabels } from "@/features/authorization/messages";
import { authorizedSettings } from "@/features/authorization/navigation";
import { getOrderMessages } from "@/features/orders/messages";
import { StaffQueryProvider } from "@/features/orders/staff-query-provider";
import { catalogPreviewMessages } from "@/features/catalog/catalog-preview-messages";
import { getProvisioningLabels } from "@/features/provisioning/messages";
import { getMessages } from "@/lib/messages";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import {
  canOpenCatalogPreview,
  canOpenSupplierManagement,
} from "@/server/authorization/catalog-preview";
import { readRoleNavigation, roleNavigationEnabled } from "@/server/authorization/role-navigation";
import { getPreferences } from "@/server/composition/preferences";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";
import { customerMasterEnabled } from "@/server/composition/customer-master";
import { customerMasterLabel } from "@/features/customers/messages";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Protects staff entry and exposes navigation for currently granted actions. */
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const identity = await requireStaffPageIdentity();
  const { locale } = await getPreferences();
  const labels = getOrderMessages(locale);
  const messages = getMessages(locale);
  const settings = authorizedSettings(identity.actions).find((section) => section !== "accounts");
  const persisted = roleNavigationEnabled() ? await readRoleNavigation(identity, "staff") : null;
  const preview = canOpenCatalogPreview(identity) ? catalogPreviewMessages(locale) : null;

  const items = persisted
    ? localizedRoleNavigation(persisted, locale)
    : [
        ...(isolatedSqlSelected()
          ? [{ id: "profile", href: "/account/profile", label: messages.myProfile }]
          : []),
        ...(identity.actions.has("staff.dashboard")
          ? [{ id: "dashboard", href: "/staff/dashboard", label: labels.dashboard }]
          : []),
        ...(identity.actions.has("order.list")
          ? [{ id: "orders", href: "/staff/orders", label: labels.myOrders }]
          : []),
        ...(identity.actions.has("order.manageList")
          ? [{ id: "orders-manage", href: "/staff/admin/orders", label: labels.adminOrders }]
          : []),
        ...(settings
          ? [
              {
                id: "settings",
                href: "/staff/settings/" + settings,
                label: getAuthorizationLabels(locale).settings,
              },
            ]
          : []),
        ...(identity.actions.has("account.list")
          ? [
              {
                id: "accounts",
                href: "/staff/settings/accounts",
                label: getProvisioningLabels(locale).manageAccounts,
              },
            ]
          : []),
      ];
  const navigation: NavigationLink[] = [...items];
  if (customerMasterEnabled() && identity.actions.has("customers.read")) {
    navigation.push({
      id: "customer-master",
      href: "/staff/customers",
      label: customerMasterLabel(locale),
    });
  }
  if (preview) {
    navigation.push({
      id: "catalog-preview",
      label: preview.catalog,
      children: [
        { id: "catalog-categories", href: "/staff/catalog/categories", label: preview.categories },
        { id: "catalog-products", href: "/staff/catalog/products", label: preview.products },
        { id: "catalog-units", href: "/staff/catalog/units", label: preview.unitManagement },
        { id: "catalog-prices", href: "/staff/catalog/prices", label: preview.prices },
        { id: "catalog-suppliers", href: "/staff/catalog/suppliers", label: preview.suppliers },
      ],
    });
  } else if (canOpenSupplierManagement(identity)) {
    const catalog = catalogPreviewMessages(locale);
    navigation.push({
      id: "catalog-management-suppliers",
      label: catalog.catalog,
      children: [
        { id: "catalog-suppliers", href: "/staff/catalog/suppliers", label: catalog.suppliers },
      ],
    });
  }

  if (
    identity.actions.has("inventory.stock.read") ||
    identity.actions.has("inventory.movements.read")
  ) {
    const catalog = catalogPreviewMessages(locale);
    navigation.push({
      id: "catalog-inventory",
      href: identity.actions.has("inventory.stock.read")
        ? "/staff/catalog/inventory"
        : "/staff/catalog/inventory/movements",
      label: catalog.stock,
    });
  }

  return (
    <AreaLayout area="staff">
      <p className="mb-2 text-sm text-muted-foreground">{messages.developmentMode}</p>
      <SessionSignOut labels={getAuthenticationMessages(locale)} />
      <CompactNavigation items={navigation} label={messages.staff} />
      <NavigationCoverage items={navigation}>
        <StaffQueryProvider>{children}</StaffQueryProvider>
      </NavigationCoverage>
    </AreaLayout>
  );
}
