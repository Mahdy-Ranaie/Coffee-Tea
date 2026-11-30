import "server-only";

import { createHash, randomBytes } from "node:crypto";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { IAuthenticationService } from "@/application/interfaces/authentication-service";
import { canAccessStaffArea, getCustomerScope } from "@/application/services/account-access";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
export const developmentSessionCookie = "pf-dev-session";
export const developmentSessionSeconds = 8 * 60 * 60;

/** Server-only binding of an opaque browser credential to a synthetic account. */
type DevelopmentSession = { userId: number; expiresAt: number };

// Keep the same registry across Next route bundles and development reloads in this process.
const processRegistry = globalThis as typeof globalThis & {
  productFlowDevelopmentSessions?: Map<string, DevelopmentSession>;
};

/** Converts a well-formed browser token to the registry key. */
function sessionKey(token?: string) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  return hashToken(token);
}

/** Derives the opaque registry key without retaining the browser credential. */
function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates an opaque session and invalidates the previous credential from this browser. */
export function replaceDevelopmentSession(userId: number, previousToken?: string) {
  const sessions = (processRegistry.productFlowDevelopmentSessions ??= new Map());
  const now = Date.now();
  for (const [key, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(key);
  }
  revokeDevelopmentSession(previousToken);
  const token = randomBytes(32).toString("base64url");
  sessions.set(hashToken(token), {
    userId,
    expiresAt: now + developmentSessionSeconds * 1000,
  });
  return token;
}

/** Invalidates the opaque selector credential for the current browser if one was supplied. */
export function revokeDevelopmentSession(token?: string) {
  const key = sessionKey(token);
  if (key) processRegistry.productFlowDevelopmentSessions?.delete(key);
}

/** Revokes all existing selector sessions of an account after password recovery. */
export function revokeDevelopmentAccountSessions(userId: number) {
  const sessions = processRegistry.productFlowDevelopmentSessions;
  if (!sessions) return;
  for (const [key, session] of sessions) {
    if (session.userId === userId) sessions.delete(key);
  }
}

/** Lists eligible synthetic principals after current account and role validation. */
export async function listDevelopmentIdentities(
  readUsers: () => Promise<readonly AuthenticatedIdentity["user"][]>,
) {
  return (await readUsers()).filter(
    (user) => canAccessStaffArea(user) || getCustomerScope(user) !== null,
  );
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Resolves the current opaque credential against the registry and revalidates the account. */
export function createDevelopmentAuthenticationService(
  readUsers: () => Promise<readonly AuthenticatedIdentity["user"][]>,
  readToken: () => Promise<string | undefined>,
): IAuthenticationService {
  return {
    async getCurrentIdentity() {
      const key = sessionKey(await readToken());
      if (!key) return null;
      const sessions = processRegistry.productFlowDevelopmentSessions;
      const session = sessions?.get(key);
      if (!session) return null;
      if (session.expiresAt <= Date.now()) {
        sessions?.delete(key);
        return null;
      }
      const users = await listDevelopmentIdentities(readUsers);
      if (sessions?.get(key) !== session || session.expiresAt <= Date.now()) return null;
      const user = users.find((record) => record.id === session.userId);
      return user ? { source: "development", user } : null;
    },
  };
}
