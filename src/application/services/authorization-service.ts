/**
 * Provides current action authorization and effective grant resolution.
 * @module authorization
 */

import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type {
  AuthorizationSnapshot,
  IAuthorizationReader,
} from "@/application/interfaces/authorization-repository";
import { AccountType } from "@/domain/entities/account";
import {
  authorizationActions,
  additiveAuthorizationActions,
  isAuthorizationAction,
  registeredActions,
  superAdminAction,
  type AuthorizationAction,
} from "./authorization-actions";
import { activeRoleIds, AuthorizationDirectory } from "./authorization-directory";

/** Redacted failure codes shared by the authorization and delivery boundaries. */
export const authorizationFailureCodes = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "UNAVAILABLE",
  "INVALID_INPUT",
  "NOT_FOUND",
  "CONFLICT",
] as const;
const knownFailures: ReadonlySet<string> = new Set(authorizationFailureCodes);

/** User-visible failures contain stable codes without grant, account or repository details. */
export type AuthorizationFailure = (typeof authorizationFailureCodes)[number];

/** Declared authorization failure raised before protected results can be returned. */
export class AuthorizationError extends Error {
  constructor(readonly code: AuthorizationFailure) {
    super(code);
    this.name = "AuthorizationError";
  }
}

/** Recognizes declared failures across independently bundled Next.js routes in the same process. */
export function isAuthorizationError(error: unknown): error is AuthorizationError {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AuthorizationError" &&
    "code" in error &&
    typeof error.code === "string" &&
    knownFailures.has(error.code)
  );
}

/** Current classified account and effective actions resolved from one committed snapshot. */
export type AuthorizationContext = Readonly<{
  user: AuthenticatedIdentity["user"];
  grants: ReadonlySet<string>;
  actions: ReadonlySet<AuthorizationAction>;
}>;

/** Validates the complete mapping set against the executable registry, including stable permission keys. */
export function hasValidActionMappings(snapshot: AuthorizationSnapshot): boolean {
  const { actions, permissions } = snapshot;
  if (
    new Set(permissions.map(({ id }) => id)).size !== permissions.length ||
    new Set(permissions.map(({ code }) => code)).size !== permissions.length ||
    new Set(actions.map(({ code }) => code)).size !== actions.length ||
    registeredActions().some(
      (action) =>
        !additiveAuthorizationActions.has(action) && !actions.some(({ code }) => code === action),
    )
  )
    return false;
  return actions.every(
    ({ code, permissionId }) =>
      isAuthorizationAction(code) &&
      permissions.some(
        ({ id, code: permission }) =>
          id === permissionId && permission === authorizationActions[code][0],
      ),
  );
}

/** Resolves the active grant union and rejects invalid assignments affecting their recipient. */
export function effectiveGrants(snapshot: AuthorizationSnapshot, userId: number) {
  const roles = activeRoleIds(snapshot, userId);
  if (!roles) return null;
  const grants = new Set<string>();
  const seen = new Set<string>();
  for (const link of snapshot.rolePermissions) {
    if (!roles.has(link.roleId)) continue;
    const pair = link.roleId + ":" + link.permissionId;
    if (seen.has(pair)) return null;
    seen.add(pair);
    if (link.revokedAt !== null) continue;
    const permission = snapshot.permissions.find(({ id }) => id === link.permissionId);
    if (!permission) return null;
    if (permission.isActive) grants.add(permission.code);
  }
  return grants;
}

/** Resolves executable actions for one current classified account and its validated grant union. */
function allowedActions(
  snapshot: AuthorizationSnapshot,
  user: AuthorizationContext["user"],
  grants: ReadonlySet<string>,
) {
  const actions = new Set<AuthorizationAction>();
  for (const mapping of snapshot.actions) {
    if (!mapping.isActive || !isAuthorizationAction(mapping.code)) continue;
    const [permission, accountType] = authorizationActions[mapping.code];
    if (
      accountType !== user.accountType ||
      !snapshot.permissions.some(({ id, isActive }) => id === mapping.permissionId && isActive)
    )
      continue;
    const bypass = user.accountType === AccountType.STAFF && user.isSuperAdmin;
    if (mapping.code === superAdminAction ? bypass : bypass || grants.has(permission))
      actions.add(mapping.code);
  }
  return actions;
}

/**
 * Revalidates classified accounts, executable mappings and active grant unions.
 * @serviceId dynamic-authorization
 */
export class AuthorizationService {
  constructor(
    private readonly reader: IAuthorizationReader,
    private readonly directory: AuthorizationDirectory,
  ) {}

  /**
   * Resolves current authorization for the server-verified principal without retaining grants.
   * @throws AuthorizationError for missing identity, invalid classification or dependency failure.
   */
  async current(identity: AuthenticatedIdentity | null): Promise<AuthorizationContext> {
    if (!identity) throw new AuthorizationError("UNAUTHENTICATED");
    try {
      return await this.resolve(identity, await this.reader.read(undefined, false));
    } catch (error) {
      if (isAuthorizationError(error)) throw error;
      throw new AuthorizationError("UNAVAILABLE");
    }
  }

  /**
   * Evaluates an existing verified session against the supplied transaction or read snapshot.
   * @throws AuthorizationError for invalid accounts, grants or registry consistency.
   */
  async resolve(identity: AuthenticatedIdentity, snapshot: AuthorizationSnapshot) {
    const context = await this.resolveAccount(snapshot, identity.user.id);
    if (context.user.accountType !== identity.user.accountType)
      throw new AuthorizationError("FORBIDDEN");
    return context;
  }

  /** Revalidates the recorded issuer of a trusted invitation; request actors use resolve with verified identity. */
  async resolveAccount(snapshot: AuthorizationSnapshot, accountId: number) {
    if (!hasValidActionMappings(snapshot)) throw new AuthorizationError("UNAVAILABLE");
    const user = (await this.directory.classify(snapshot)).find(({ id }) => id === accountId);
    const grants = effectiveGrants(snapshot, accountId);
    if (!user || !grants) throw new AuthorizationError("FORBIDDEN");
    return {
      user,
      grants,
      actions: allowedActions(snapshot, user, grants),
    } satisfies AuthorizationContext;
  }

  /** Projects accounts eligible for one current action for previously authorized staff directory queries. */
  async eligibleAccounts(action: AuthorizationAction) {
    const snapshot = await this.reader.read(undefined, false);
    if (!hasValidActionMappings(snapshot)) throw new AuthorizationError("UNAVAILABLE");
    return (await this.directory.classify(snapshot)).filter((user) => {
      const grants = effectiveGrants(snapshot, user.id);
      return grants !== null && allowedActions(snapshot, user, grants).has(action);
    });
  }

  /** Requires one trusted executable action against current permissions before returning its context. */
  async require(identity: AuthenticatedIdentity | null, action: AuthorizationAction) {
    const context = await this.current(identity);
    requireAuthorizationAction(context, action);
    return context;
  }
}

/** Rejects unavailable, unknown or ungranted actions within an already resolved operation context. */
export function requireAuthorizationAction(
  context: AuthorizationContext,
  action: AuthorizationAction,
) {
  if (!context.actions.has(action)) throw new AuthorizationError("FORBIDDEN");
}

/** Rejects a change that would exclude the final eligible Super Admin from the active directory. */
export async function requireRemainingSuperAdmin(
  directory: AuthorizationDirectory,
  snapshot: AuthorizationSnapshot,
  excludedId: number,
) {
  const accounts = await directory.classify(snapshot);
  if (!accounts.some(({ id, isSuperAdmin }) => id !== excludedId && isSuperAdmin))
    throw new AuthorizationError("CONFLICT");
}
