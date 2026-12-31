import type { ReactNode } from "react";
import { CompactNavigation } from "@/components/layouts/compact-navigation";
import { AreaLayout } from "@/components/layouts/area-layout";
import { RoleNavigation } from "@/components/layouts/role-navigation";
import { SessionSignOut } from "@/features/authentication/session-sign-out";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { requireCustomerPageIdentity } from "@/server/authorization/customer";
import { readRoleNavigation, roleNavigationEnabled } from "@/server/authorization/role-navigation";
import { getPreferences } from "@/server/composition/preferences";
import { getMessages } from "@/lib/messages";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Protects customer navigation and offers sign-out for the active session. */
export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const [identity, { locale }] = await Promise.all([
    requireCustomerPageIdentity(),
    getPreferences(),
  ]);
  const persisted = roleNavigationEnabled() ? await readRoleNavigation(identity, "customer") : null;
  return (
    <AreaLayout area="customer">
      <SessionSignOut labels={getAuthenticationMessages(locale)} />
      {persisted ? (
        <RoleNavigation items={persisted} locale={locale} label={getMessages(locale).customer} />
      ) : (
        isolatedSqlSelected() && (
          <CompactNavigation
            label={getMessages(locale).customer}
            items={[
              { id: "profile", href: "/account/profile", label: getMessages(locale).myProfile },
            ]}
          />
        )
      )}
      {children}
    </AreaLayout>
  );
}
