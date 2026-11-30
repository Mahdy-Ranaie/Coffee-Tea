import type { ReactNode } from "react";
import { AreaLayout } from "@/components/layouts/area-layout";
import { SessionSignOut } from "@/features/authentication/session-sign-out";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { requireCustomerPageIdentity } from "@/server/authorization/customer";
import { getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Protects customer navigation and offers sign-out for the active session. */
export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const [, { locale }] = await Promise.all([requireCustomerPageIdentity(), getPreferences()]);
  return (
    <AreaLayout area="customer">
      <SessionSignOut labels={getAuthenticationMessages(locale)} />
      {children}
    </AreaLayout>
  );
}
