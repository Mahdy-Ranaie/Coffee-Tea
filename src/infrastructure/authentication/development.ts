import "server-only";

import type { IAuthenticationService } from "@/application/interfaces/authentication-service";
import { readOrderUsers } from "@/infrastructure/persistence/repositories/json/order-store";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const profileIds = { admin: 1, seller: 2, seller2: 3 } as const;

export const developmentAuthenticationService: IAuthenticationService = {
  async getCurrentIdentity() {
    const profile = process.env.DEV_AUTH_PROFILE ?? "admin";
    if (!Object.hasOwn(profileIds, profile)) return null;
    const users = await readOrderUsers();
    const user = users.find(
      (record) => record.id === profileIds[profile as keyof typeof profileIds] && record.isActive,
    );
    return user ? { source: "development", user } : null;
  },
};
