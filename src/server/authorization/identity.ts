import "server-only";

import { cache } from "react";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import { AccountType } from "@/domain/entities/account";
import { createAuthenticationService } from "@/server/composition/authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Resolves the browser's current identity once per server render. */
export const getCurrentIdentity = cache(() => createAuthenticationService().getCurrentIdentity());

/** Returns the home route for the current account classification. */
export function identityDashboard(user: AuthenticatedIdentity["user"]) {
  return user.accountType === AccountType.CUSTOMER ? "/customer/dashboard" : "/staff/dashboard";
}
