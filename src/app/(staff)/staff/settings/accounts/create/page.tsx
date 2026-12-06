import { notFound } from "next/navigation";
import { ProvisionAccountForm } from "@/features/provisioning/admin-forms";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getPreferences } from "@/server/composition/preferences";
import { requireProvisioningRuntime } from "@/server/provisioning/pages";
import { accountExtensionsEnabled } from "@/server/config/account-extensions";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens provisioning for the classifications covered by the actor's current grants. */
export default async function ProvisionPage() {
  const [{ actions }, { locale }] = await Promise.all([
    requireStaffPageIdentity(),
    getPreferences(),
    requireProvisioningRuntime(),
  ]);
  const staff = actions.has("account.provisionStaff");
  const customer = actions.has("account.provisionCustomer");
  if (!staff && !customer) notFound();
  return (
    <ProvisionAccountForm
      locale={locale}
      staff={staff}
      customer={customer}
      list={actions.has("account.list")}
      extensionEnabled={accountExtensionsEnabled()}
    />
  );
}
