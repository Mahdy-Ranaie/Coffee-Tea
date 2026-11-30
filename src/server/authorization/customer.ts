import "server-only";

import { notFound, redirect } from "next/navigation";
import { getCustomerScope } from "@/application/services/account-access";
import { AccountType } from "@/domain/entities/account";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity, identityDashboard } from "@/server/authorization/identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Requires an active customer session and derives ownership from its verified account association. */
export async function requireCustomerPageIdentity() {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/auth/login");
  if (identity.user.accountType !== AccountType.CUSTOMER)
    redirect(identityDashboard(identity.user));
  const authorization = await currentAuthorization(identity).catch(() => null);
  if (!authorization?.actions.has("customer.dashboard")) notFound();
  const customerId = getCustomerScope(authorization.user);
  if (customerId === null) notFound();
  return { ...identity, user: authorization.user, customerId };
}
