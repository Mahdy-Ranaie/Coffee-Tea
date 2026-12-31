import type { ReactNode } from "react";
import Link from "next/link";
import { RoleNavigation } from "@/components/layouts/role-navigation";
import { readRoleNavigation, roleNavigationEnabled } from "@/server/authorization/role-navigation";
import { AreaLayout } from "@/components/layouts/area-layout";
import { SessionSignOut } from "@/features/authentication/session-sign-out";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { requireCustomerPageIdentity } from "@/server/authorization/customer";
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
          <nav aria-label={getMessages(locale).customer} className="mb-7 text-sm font-semibold">
            <Link className="hover:underline" href="/account/profile" prefetch={false}>
              {getMessages(locale).myProfile}
            </Link>
          </nav>
        )
      )}
      {children}
    </AreaLayout>
  );
}
