import type { ReactNode } from "react";
import { AreaLayout } from "@/components/layouts/area-layout";
import { DevelopmentSessionControls } from "@/components/layouts/development-session-controls";
import { SessionSignOut } from "@/features/authentication/session-sign-out";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { getMessages } from "@/lib/messages";
import { requireCustomerPageIdentity } from "@/server/authorization/customer";
import { getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Protects customer navigation and offers explicit switching for active local sessions. */
export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const [identity, { locale }] = await Promise.all([
    requireCustomerPageIdentity(),
    getPreferences(),
  ]);
  const labels = getMessages(locale);
  return (
    <AreaLayout area="customer">
      {identity.source === "development" && (
        <DevelopmentSessionControls
          label={labels.developmentMode}
          switchLabel={labels.switchUser}
        />
      )}
      {identity.source === "session" && (
        <SessionSignOut labels={getAuthenticationMessages(locale)} />
      )}
      {children}
    </AreaLayout>
  );
}
