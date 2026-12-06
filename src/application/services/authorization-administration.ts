import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { IAuthorizationUnitOfWork } from "@/application/interfaces/authorization-repository";
import {
  authorizationMutationSchemas,
  type AuthorizationMutation,
  type AuthorizationMutationInput,
} from "@/application/validation/authorization";
import { AuthorizationChanges, type AuthorizationChange } from "./authorization-changes";
import type { AuthorizationDirectory } from "./authorization-directory";
import {
  AuthorizationError,
  isAuthorizationError,
  requireAuthorizationAction,
  type AuthorizationService,
} from "./authorization-service";

/** Executes sensitive administrative mutations using current authorization and transactional audit. */
export class AuthorizationAdministration {
  constructor(
    private readonly unitOfWork: IAuthorizationUnitOfWork,
    private readonly authorization: AuthorizationService,
    private readonly directory: AuthorizationDirectory,
    private readonly now: () => string,
  ) {}

  /**
   * Resolves the session inside the write boundary, verifies the action and commits the change with audit.
   * Rejections roll back changes and append a separate redacted event for a verified actor.
   * @throws AuthorizationError when authorization, validation or a protected invariant fails.
   */
  async execute(
    identity: () => Promise<AuthenticatedIdentity | null>,
    action: AuthorizationMutation,
    body: unknown,
  ) {
    let actorId: number | null = null;
    try {
      return await this.unitOfWork.execute(async (tx) => {
        const session = await identity();
        if (!session) throw new AuthorizationError("UNAUTHENTICATED");
        actorId = session.user.id;
        const actor = await this.authorization.resolve(session, tx.snapshot());
        requireAuthorizationAction(actor, "staff.enter");
        requireAuthorizationAction(actor, action);
        const at = this.now();
        const result = await applyChange(
          new AuthorizationChanges(tx, actor, this.directory, at),
          action,
          body,
        );
        tx.appendAudit({ actorId, at, action, outcome: "applied", ...result });
        return { id: result.resourceId };
      });
    } catch (error) {
      const failure = isAuthorizationError(error) ? error : new AuthorizationError("UNAVAILABLE");
      if (actorId !== null) {
        const verifiedActor = actorId;
        await this.unitOfWork.execute(async (tx) => {
          tx.appendAudit({
            at: this.now(),
            actorId: verifiedActor,
            action,
            resourceId: null,
            outcome: "rejected",
            reason: failure.code,
          });
        });
      }
      throw failure;
    }
  }
}

/** Parses only the body schema for the selected administrative operation. */
function parse<Operation extends AuthorizationMutation>(
  operation: Operation,
  body: unknown,
): AuthorizationMutationInput<Operation> {
  const result = authorizationMutationSchemas[operation].safeParse(body);
  if (!result.success) throw new AuthorizationError("INVALID_INPUT");
  if ("titleFa" in result.data || "titleEn" in result.data || "expectedTitles" in result.data)
    throw new AuthorizationError("INVALID_INPUT");
  return result.data as AuthorizationMutationInput<Operation>;
}

/** Invokes the narrow change handler associated with the trusted action. */
function applyChange(
  changes: AuthorizationChanges,
  action: AuthorizationMutation,
  body: unknown,
): Promise<AuthorizationChange> | AuthorizationChange {
  switch (action) {
    case "role.create":
      return changes.createRole(parse(action, body));
    case "role.update":
    case "role.deactivate":
      return changes.changeRole(parse(action, body));
    case "permission.create":
      return changes.createPermission(parse(action, body));
    case "permission.update":
    case "permission.deactivate":
      return changes.changePermission(parse(action, body));
    case "assignment.userRoleGrant":
    case "assignment.userRoleRevoke":
      return changes.userRole(parse(action, body), action === "assignment.userRoleGrant");
    case "assignment.rolePermissionGrant":
    case "assignment.rolePermissionRevoke":
      return changes.rolePermission(
        parse(action, body),
        action === "assignment.rolePermissionGrant",
      );
    case "account.superAdminUpdate":
      return changes.superAdmin(parse(action, body));
  }
}
