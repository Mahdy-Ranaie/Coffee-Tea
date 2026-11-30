import "server-only";

import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import {
  AuthorizationError,
  isAuthorizationError,
  type AuthorizationContext,
} from "@/application/services/authorization-service";
import { getAuthorizationRuntime } from "@/server/composition/authorization";

/** Resolves current authorization from an explicit server-verified identity. */
export async function currentAuthorization(
  identity: AuthenticatedIdentity | null,
): Promise<AuthorizationContext> {
  if (!identity) throw new AuthorizationError("UNAUTHENTICATED");
  try {
    const runtime = await getAuthorizationRuntime();
    if (!runtime) throw new AuthorizationError("UNAVAILABLE");
    return await runtime.service.current(identity);
  } catch (error) {
    if (isAuthorizationError(error)) throw error;
    throw new AuthorizationError("UNAVAILABLE");
  }
}
