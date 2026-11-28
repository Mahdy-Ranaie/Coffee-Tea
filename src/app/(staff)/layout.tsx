import Link from "next/link";
import type { ReactNode } from "react";
import { canManageOrders, canSell } from "@/application/services/order-service";
import { AreaLayout } from "@/components/layouts/area-layout";
import { getOrderMessages } from "@/features/orders/messages";
import { StaffQueryProvider } from "@/features/orders/staff-query-provider";
import { getMessages } from "@/lib/messages";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const identity = await requireStaffPageIdentity();
  const { locale } = await getPreferences();
  const labels = getOrderMessages(locale);

  return (
    <AreaLayout area="staff">
      {identity.source === "development" && (
        <p className="mb-4 inline-flex rounded-md bg-muted px-2.5 py-1 text-sm font-medium text-muted-foreground">
          {getMessages(locale).developmentMode}
        </p>
      )}
      <nav
        aria-label={getMessages(locale).staff}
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
