import "server-only";

import { notFound, redirect } from "next/navigation";
import { AuthorizationError } from "@/application/services/authorization-service";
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
  const scoped = await customerScope(identity).catch(() => null);
  if (!scoped) notFound();
  return scoped;
}

/** Resolves current grants and the active customer association for both pages and REST reads. */
async function customerScope(
  identity: NonNullable<Awaited<ReturnType<typeof getCurrentIdentity>>>,
) {
  const authorization = await currentAuthorization(identity);
  const customerId = getCustomerScope(authorization.user);
  if (!authorization.actions.has("customer.dashboard") || customerId === null) {
    throw new AuthorizationError("FORBIDDEN");
  }
  return { ...identity, ...authorization, customerId };
}

/** Rejects missing sessions and noncustomer accounts without issuing a page redirect. */
export async function requireCustomerApiIdentity() {
  const identity = await getCurrentIdentity();
  if (!identity) throw new AuthorizationError("UNAUTHENTICATED");
  if (identity.user.accountType !== AccountType.CUSTOMER) throw new AuthorizationError("FORBIDDEN");
  return customerScope(identity);
}
