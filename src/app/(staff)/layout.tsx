import Link from "next/link";
import type { ReactNode } from "react";
import { AreaLayout } from "@/components/layouts/area-layout";
import { DevelopmentSessionControls } from "@/components/layouts/development-session-controls";
import { SessionSignOut } from "@/features/authentication/session-sign-out";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { getAuthorizationLabels } from "@/features/authorization/messages";
import { authorizedSettings } from "@/features/authorization/navigation";
import { getOrderMessages } from "@/features/orders/messages";
import { StaffQueryProvider } from "@/features/orders/staff-query-provider";
import { getMessages } from "@/lib/messages";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Protects staff entry and exposes navigation for currently granted actions. */
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const identity = await requireStaffPageIdentity();
  const { locale } = await getPreferences();
  const labels = getOrderMessages(locale);
  const messages = getMessages(locale);
  const [settings] = authorizedSettings(identity.actions);

  return (
    <AreaLayout area="staff">
      {identity.source === "development" && (
        <DevelopmentSessionControls
          label={messages.developmentMode}
          switchLabel={messages.switchUser}
        />
      )}
      {identity.source === "session" && (
        <SessionSignOut labels={getAuthenticationMessages(locale)} />
      )}
      <nav
        aria-label={messages.staff}
        className="mb-7 flex flex-wrap gap-x-5 gap-y-2 border-b border-border/60 pb-3 text-sm font-semibold"
      >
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
      </nav>
      <StaffQueryProvider>{children}</StaffQueryProvider>
    </AreaLayout>
  );
}
