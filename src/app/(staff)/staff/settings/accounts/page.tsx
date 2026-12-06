import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { AccountGrid } from "@/features/provisioning/account-grid";
import { getProvisioningLabels } from "@/features/provisioning/messages";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getPreferences } from "@/server/composition/preferences";
import { requireProvisioningRuntime } from "@/server/provisioning/pages";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens the administrative directory for a verified staff actor with the list action. */
export default async function AccountsPage() {
  const [{ actions }, { locale }] = await Promise.all([
    requireStaffPageIdentity("account.list"),
    getPreferences(),
    requireProvisioningRuntime(),
  ]);
  const labels = getProvisioningLabels(locale);
  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">{labels.accounts}</h1>
        {(actions.has("account.provisionStaff") || actions.has("account.provisionCustomer")) && (
          <Link href="/staff/settings/accounts/create" className={buttonStyles("positive")}>
            {labels.provision}
          </Link>
        )}
      </header>
      <AccountGrid locale={locale} />
    </section>
  );
}
