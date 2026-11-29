/**
 * Provides guarded access to staff pages and data.
 * @module staff-authentication
 */

import "server-only";

import { redirect } from "next/navigation";
import { canAccessStaffArea } from "@/application/services/account-access";
import { getCurrentIdentity, identityDashboard } from "@/server/authorization/identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/**
 * Returns the current verified identity only if its active staff role permits area access.
 * @serviceId staff-authentication
 */
export async function getStaffIdentity() {
  const identity = await getCurrentIdentity();
  return identity && canAccessStaffArea(identity.user) ? identity : null;
}

/** Returns the active staff identity or redirects to selection or the current account's own area. */
export async function requireStaffPageIdentity() {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/auth/login");
  if (!canAccessStaffArea(identity.user)) redirect(identityDashboard(identity.user));
  return identity;
}
