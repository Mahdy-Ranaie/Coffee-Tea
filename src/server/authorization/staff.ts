import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import { createAuthenticationService } from "@/server/composition/authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
export const getStaffIdentity = cache(async () => {
  const identity = await createAuthenticationService().getCurrentIdentity();
  // Live session identities will need the staff authorization policy when it is implemented.
  return identity?.source === "development" && identity.user.isActive ? identity : null;
});

export async function requireStaffPageIdentity() {
  const identity = await getStaffIdentity();
  if (!identity) redirect("/auth/login");
  return identity;
}
