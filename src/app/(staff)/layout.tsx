import Link from "next/link";
import type { ReactNode } from "react";
import { canManageOrders, canSell } from "@/application/services/order-service";
import { AreaLayout } from "@/components/layouts/area-layout";
import { DevelopmentSessionControls } from "@/components/layouts/development-session-controls";
import { SessionSignOut } from "@/features/authentication/session-sign-out";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { getOrderMessages } from "@/features/orders/messages";
import { StaffQueryProvider } from "@/features/orders/staff-query-provider";
import { getMessages } from "@/lib/messages";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Protects the staff area and exposes only navigation available to the current staff role. */
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const identity = await requireStaffPageIdentity();
  const { locale } = await getPreferences();
  const labels = getOrderMessages(locale);
  const messages = getMessages(locale);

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
        <Link className="hover:underline" href="/staff/dashboard">
          {labels.dashboard}
        </Link>
        {canSell(identity.user) && (
          <Link className="hover:underline" href="/staff/orders">
            {labels.myOrders}
          </Link>
        )}
        {canManageOrders(identity.user) && (
          <Link className="hover:underline" href="/staff/admin/orders">
            {labels.adminOrders}
          </Link>
        )}
      </nav>
      <StaffQueryProvider>{children}</StaffQueryProvider>
    </AreaLayout>
  );
}
