import "server-only";

import { notFound, redirect } from "next/navigation";
import { getCustomerScope } from "@/application/services/account-access";
import { isAuthorizationError } from "@/application/services/authorization-service";
import { AccountType } from "@/domain/entities/account";
import { SqlServerProfileRepository } from "@/infrastructure/persistence/repositories/sql-server/profile-repository";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";
import { getIsolatedRuntimeSql } from "./isolated-sql-server";

/** Requires the signed-in, currently eligible subject before opening a My Profile workflow. */
export async function requireOwnProfileIdentity() {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/auth/login");

  const { user, actions } = await currentAuthorization(identity).catch((error: unknown) => {
    if (isAuthorizationError(error) && ["FORBIDDEN", "UNAUTHENTICATED"].includes(error.code))
      notFound();
    throw error;
  });
  const customerId = getCustomerScope(user);
  const eligible =
    user.accountType === AccountType.STAFF
      ? user.isActive && actions.has("staff.enter")
      : customerId !== null && actions.has("customer.dashboard");
  if (!eligible) notFound();
  return { user, customerId };
}

/** Reads only the eligible subject's allowlisted SQL profile. */
export async function readOwnProfile() {
  const { user, customerId } = await requireOwnProfileIdentity();
  if (!isolatedSqlSelected()) notFound();
  const repository = new SqlServerProfileRepository(
    await getIsolatedRuntimeSql(),
    process.env.PRODUCT_FLOW_MULTILINGUAL_TITLES === "1",
  );
  const profile = await repository.readOwnProfile(user.id, user.accountType, customerId);
  if (!profile) notFound();
  return profile;
}
