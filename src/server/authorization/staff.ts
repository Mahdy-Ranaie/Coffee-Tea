/**
 * Provides guarded access to staff pages and data.
 * @module staff-authentication
 */

import "server-only";

import { notFound, redirect } from "next/navigation";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import { AuthorizationError } from "@/application/services/authorization-service";
import { AccountType } from "@/domain/entities/account";
import { currentAuthorization, currentPageAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity, identityDashboard } from "@/server/authorization/identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/**
 * Returns the current verified identity and grants only when the staff entry action is granted.
 * @serviceId staff-authentication
 */
export async function getStaffIdentity() {
  const identity = await getCurrentIdentity();
  if (!identity || identity.user.accountType !== AccountType.STAFF) return null;
  const context = await currentAuthorization(identity);
  if (!context.actions.has("staff.enter")) throw new AuthorizationError("FORBIDDEN");
  return { ...identity, ...context };
}

/** Returns the active staff identity or redirects to selection or the current account's own area. */
export async function requireStaffPageIdentity(action: AuthorizationAction = "staff.enter") {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/auth/login");
  if (identity.user.accountType !== AccountType.STAFF) redirect(identityDashboard(identity.user));
  const context = await currentPageAuthorization(identity).catch(() => null);
  if (!context?.actions.has("staff.enter") || !context.actions.has(action)) notFound();
  return { ...identity, ...context };
}
