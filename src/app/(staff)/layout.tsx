import Link from "next/link";
import { RoleNavigation } from "@/components/layouts/role-navigation";
import { readRoleNavigation, roleNavigationEnabled } from "@/server/authorization/role-navigation";
import type { ReactNode } from "react";
import { AreaLayout } from "@/components/layouts/area-layout";
import { SessionSignOut } from "@/features/authentication/session-sign-out";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { getAuthorizationLabels } from "@/features/authorization/messages";
import { authorizedSettings } from "@/features/authorization/navigation";
import { getOrderMessages } from "@/features/orders/messages";
import { StaffQueryProvider } from "@/features/orders/staff-query-provider";
import { getProvisioningLabels } from "@/features/provisioning/messages";
import { getMessages } from "@/lib/messages";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getPreferences } from "@/server/composition/preferences";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";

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
  return (
    <AreaLayout area="staff">
      <p className="mb-2 text-sm text-muted-foreground">{messages.developmentMode}</p>
      <SessionSignOut labels={getAuthenticationMessages(locale)} />
      {persisted ? (
        <RoleNavigation items={persisted} locale={locale} label={messages.staff} />
      ) : (
        <nav
          aria-label={messages.staff}
          className="mb-7 flex flex-wrap gap-x-5 gap-y-2 border-b border-border/60 pb-3 text-sm font-semibold"
        >
          {isolatedSqlSelected() && (
            <Link className="hover:underline" href="/account/profile" prefetch={false}>
              {messages.myProfile}
            </Link>
          )}
          {identity.actions.has("staff.dashboard") && (
            <Link className="hover:underline" href="/staff/dashboard">
              {labels.dashboard}
            </Link>
          )}
          {identity.actions.has("order.list") && (
            <Link className="hover:underline" href="/staff/orders">
              {labels.myOrders}
            </Link>
          )}
          {identity.actions.has("order.manageList") && (
            <Link className="hover:underline" href="/staff/admin/orders">
              {labels.adminOrders}
            </Link>
          )}
          {settings && (
            <Link className="hover:underline" href={"/staff/settings/" + settings}>
              {getAuthorizationLabels(locale).settings}
            </Link>
          )}
          {identity.actions.has("account.list") && (
            <Link className="hover:underline" href="/staff/settings/accounts">
              {getProvisioningLabels(locale).manageAccounts}
            </Link>
          )}
        </nav>
      )}
      <StaffQueryProvider>{children}</StaffQueryProvider>
    </AreaLayout>
  );
}
