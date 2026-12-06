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

/** Resolves the current browser's eligible subject and reads only that person's SQL profile. */
export async function readOwnProfile() {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/auth/login");
  if (!isolatedSqlSelected()) notFound();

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

  const repository = new SqlServerProfileRepository(
    await getIsolatedRuntimeSql(),
    process.env.PRODUCT_FLOW_MULTILINGUAL_TITLES === "1",
  );
  const profile = await repository.readOwnProfile(user.id, user.accountType, customerId);
  if (!profile) notFound();
  return profile;
}
