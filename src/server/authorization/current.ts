import "server-only";

import { cache } from "react";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import {
  AuthorizationError,
  isAuthorizationError,
  type AuthorizationContext,
} from "@/application/services/authorization-service";
import { getAuthorizationRuntime } from "@/server/composition/authorization";
import { getIsolatedAuthorization } from "@/server/composition/application-authentication";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";

/** Resolves current authorization from an explicit server-verified identity. */
export async function currentAuthorization(
  identity: AuthenticatedIdentity | null,
): Promise<AuthorizationContext> {
  if (!identity) throw new AuthorizationError("UNAUTHENTICATED");
  try {
    const runtime = await (isolatedSqlSelected()
      ? getIsolatedAuthorization()
      : getAuthorizationRuntime());
    if (!runtime) throw new AuthorizationError("UNAVAILABLE");
    return await runtime.service.current(identity);
  } catch (error) {
    if (isAuthorizationError(error)) throw error;
    throw new AuthorizationError("UNAVAILABLE");
  }
}

/** Reuses verified grants only within the same React server render. */
export const currentPageAuthorization = cache(currentAuthorization);
