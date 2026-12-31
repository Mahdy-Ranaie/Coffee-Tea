import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { customerMasterEnabled } from "@/server/composition/customer-master";
import { getPreferences } from "@/server/composition/preferences";
import { CustomerMasterScreen } from "@/features/customers/customer-master-screen";

/** Staff-only Customer master page using the independent current read grant. */
export default async function CustomerMasterPage() {
  const actor = await requireStaffPageIdentity("customers.read");
  const { locale } = await getPreferences();
  return (
    <CustomerMasterScreen
      locale={locale}
      actorId={actor.user.id}
      available={customerMasterEnabled()}
      canCreate={actor.actions.has("customers.create")}
      canUpdate={actor.actions.has("customers.update")}
    />
  );
}
