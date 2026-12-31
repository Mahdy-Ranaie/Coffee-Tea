import { notFound } from "next/navigation";
import { isAuthorizationError } from "@/application/services/authorization-service";
import {
  accountIdSchema,
  provisioningAdminSchemas,
  type ProvisioningAdminAction,
} from "@/application/validation/provisioning";
import { AccountType } from "@/domain/entities/account";
import { AccountDetailForm } from "@/features/provisioning/admin-forms";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";
import { requireProvisioningRuntime } from "@/server/provisioning/pages";
import {
  readAccountExtension,
  showsAssistedActivation,
} from "@/server/provisioning/account-extension-reads";
import { accountExtensionsEnabled } from "@/server/config/account-extensions";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Loads the current limited account projection only after independent detail authorization. */
export default async function AccountDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const id = accountIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const [identity, { locale }, { provisioningQueries }] = await Promise.all([
    requireStaffPageIdentity("account.detail"),
    getPreferences(),
    requireProvisioningRuntime(),
  ]);
  const account = await provisioningQueries.detail(identity, id.data).catch((error: unknown) => {
    if (isAuthorizationError(error) && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN"))
      notFound();
    throw error;
  });
  const actions = (Object.keys(provisioningAdminSchemas) as ProvisioningAdminAction[]).filter(
    (action) => identity.actions.has(action),
  );
  const invitationAction =
    account.classification === AccountType.STAFF
      ? "account.provisionStaff"
      : "account.provisionCustomer";
  const renewable = Boolean(account.invitationExpired && identity.actions.has(invitationAction));
  const [extension, assistedActionVisible] = await Promise.all([
    readAccountExtension(id.data),
    account.classification === AccountType.STAFF &&
    account.status === "PENDING_ACTIVATION" &&
    !account.isSuperAdmin &&
    account.id !== identity.user.id
      ? showsAssistedActivation(identity)
      : false,
  ]);
  return (
    <AccountDetailForm
      account={{ ...account, ...extension }}
      locale={locale}
      timeZone={getShopTimeZone()}
      actions={actions}
      renewable={renewable}
      extensionEnabled={accountExtensionsEnabled()}
      assistedActionVisible={assistedActionVisible}
      canOpenSuperAdminAssignments={
        identity.actions.has("account.superAdminUpdate") &&
        identity.actions.has("assignment.list") &&
        identity.actions.has("assignment.accountList")
      }
    />
  );
}
