import "server-only";

import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import {
  AuthorizationError,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import {
  authorizationMutationSchemas,
  type AuthorizationMutation,
} from "@/application/validation/authorization";
import {
  provisioningAdminSchemas,
  type ProvisioningAdminAction,
} from "@/application/validation/provisioning";
import { normalizeBusinessText } from "@/lib/business-text.mjs";
import {
  digestGuardedRequest,
  type GuardedCanonicalValue,
} from "@/infrastructure/authentication/guarded-request-digests";
import type { GuardedReceiptRequest } from "@/infrastructure/persistence/guarded-receipt-repository";
import type { GuardedSessionBinding } from "@/infrastructure/persistence/guarded-session-repository";
import type { GuardedCredentialsDependencies } from "./guarded-credentials";
import { localizedRoleWritesEnabled } from "./preferences";
import { accountExtensionsEnabled } from "@/server/config/account-extensions";

/** Approved application-owned administration operations. Permission definitions are owner-maintained. */
export type GuardedAdminAction =
  | Exclude<AuthorizationMutation, `permission.${string}`>
  | Exclude<ProvisioningAdminAction, "account.authorizeAssistedActivation">;

const procedures = {
  "account.provisionStaff": [1, Prisma.sql`guarded.ProvisionStaff`],
  "account.provisionCustomer": [2, Prisma.sql`guarded.ProvisionCustomer`],
  "account.update": [5, Prisma.sql`guarded.RenameAccount`],
  "account.renewInvitation": [6, Prisma.sql`guarded.RenewInvitation`],
  "account.deactivate": [7, Prisma.sql`guarded.DeactivateAccount`],
  "account.reactivate": [8, Prisma.sql`guarded.ReactivateAccount`],
  "account.restorePendingActivation": [26, Prisma.sql`guarded.RestorePendingActivation`],
  "role.create": [18, Prisma.sql`guarded.CreateRole`],
  "role.update": [19, Prisma.sql`guarded.EditRoleMetadata`],
  "role.deactivate": [20, Prisma.sql`guarded.DeactivateRole`],
  "assignment.userRoleGrant": [21, Prisma.sql`guarded.ChangeUserRoleAssignment`],
  "assignment.userRoleRevoke": [21, Prisma.sql`guarded.ChangeUserRoleAssignment`],
  "assignment.rolePermissionGrant": [22, Prisma.sql`guarded.ChangeRolePermissionAssignment`],
  "assignment.rolePermissionRevoke": [22, Prisma.sql`guarded.ChangeRolePermissionAssignment`],
  "account.superAdminUpdate": [23, Prisma.sql`guarded.SetSuperAdminFlag`],
} as const satisfies Record<GuardedAdminAction, readonly [number, Prisma.Sql]>;

/** Checks the fixed dispatch table before accepting an administrative action. */
export function isGuardedAdminAction(action: string): action is GuardedAdminAction {
  return Object.hasOwn(procedures, action);
}

const applied = {
  contract_version: z.literal(1),
  outcome: z.literal(1),
  reason: z.literal("OK"),
};
const denial = z.enum([
  "INVALID_INPUT",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "EXPIRED",
]);
const resultSchema = z.union([
  z.object({ ...applied, resource_id: z.int().positive() }),
  z.object({ contract_version: z.literal(1), outcome: z.literal(3), reason: denial }),
]);
const serializable = { isolationLevel: "Serializable", timeout: 10000 } as const;
type AdminValue = Extract<GuardedCanonicalValue, string | number | boolean | bigint | null>;

/** Preserves the legacy procedure arguments and receipt shape when email is omitted. */
function emailArguments(email: string | null | undefined, edit = false): AdminValue[] {
  if (email === undefined) return [];
  if (!accountExtensionsEnabled()) throw new AuthorizationError("UNAVAILABLE");
  return edit ? [true, email] : [email];
}

/** Validates the existing HTTP input contract without retaining caller-controlled extras. */
function input<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new AuthorizationError("INVALID_INPUT");
  return parsed.data;
}

/** Dispatches fixed GWP statements using restricted runtime reads and guarded writes. */
export class GuardedAdministration {
  /** Receives the verified connections and active versioned receipt key. */
  constructor(
    private readonly runtime: PrismaClient,
    private readonly writer: GuardedCredentialsDependencies["writer"],
    private readonly key: Uint8Array,
    private readonly keyVersion: number,
  ) {}

  /**
   * Requires verified actor/session evidence. On a business rejection the writer
   * rolls back before recording the approved redacted rejection in a new transaction.
   * Expected versions and assignment occurrences are revalidated inside the procedure.
   */
  async execute(actor: GuardedSessionBinding | null, action: GuardedAdminAction, body: unknown) {
    if (!actor) throw new AuthorizationError("UNAUTHENTICATED");
    const [procedureId, procedure] = procedures[action];
    const args = await this.arguments(action, body).catch((error: unknown) => {
      if (isAuthorizationError(error) && error.code === "INVALID_INPUT") return null;
      throw error;
    });
    const denied = new Error("Guarded administrative operation was rejected.");
    let rejection: { request: GuardedReceiptRequest; reason: z.infer<typeof denial> } | undefined;
    try {
      return await this.writer.$transaction(async (transaction) => {
        const [clock] = await transaction.$queryRaw<{ utc: string }[]>`
          SELECT CONVERT(varchar(27),SYSUTCDATETIME(),126) AS utc;
        `;
        if (!clock) throw new Error("SQL Server returned no UTC clock row.");
        const request = digestGuardedRequest(
          this.key,
          {
            requestId: randomUUID(),
            issuedAtUtc: clock.utc,
            procedureId,
            keyVersion: this.keyVersion,
          },
          { ...actor },
          { action, args },
        );
        if (args === null) {
          rejection = { request, reason: "INVALID_INPUT" };
          throw denied;
        }
        const rows = await transaction.$queryRaw`
          DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier,${request.requestId});
          DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7),${request.issuedAtUtc},126);
          EXEC ${procedure} @request_id,@issued_at,${request.bindingDigest},${request.requestDigest},
            ${request.keyVersion},${actor.accountId},${actor.sessionReference},${Prisma.join(args)};
        `;
        const result = z.tuple([resultSchema]).safeParse(rows);
        if (!result.success) throw new Error("Unexpected guarded administration result contract.");
        const [row] = result.data;
        if (row.outcome === 1) return { id: row.resource_id };
        rejection = { request, reason: row.reason };
        throw denied;
      }, serializable);
    } catch (error) {
      if (error !== denied || !rejection) throw error;
      const { request, reason } = rejection;
      await this.writer.$transaction(async (transaction) => {
        const result = await transaction.$queryRaw`
          DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier,${request.requestId});
          DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7),${request.issuedAtUtc},126);
          EXEC guarded.RecordVerifiedRejection @request_id,@issued_at,${request.bindingDigest},
            ${request.requestDigest},${request.keyVersion},${actor.accountId},${actor.sessionReference},
            ${procedureId},${action},${reason};
        `;
        if (
          !z.tuple([z.object({ ...applied, audit_id: z.int().positive() })]).safeParse(result)
            .success
        ) {
          throw new Error("Guarded rejection audit was not recorded.");
        }
      }, serializable);
      throw new AuthorizationError(reason === "EXPIRED" ? "CONFLICT" : reason);
    }
  }

  /** Builds bound parameters from validated input and the latest relational versions. */
  private async arguments(action: GuardedAdminAction, body: unknown): Promise<AdminValue[]> {
    switch (action) {
      case "account.provisionStaff": {
        const data = input(provisioningAdminSchemas[action], body);
        return [
          data.name,
          data.mobile,
          JSON.stringify(data.roleIds),
          ...emailArguments(data.email),
        ];
      }
      case "account.provisionCustomer": {
        const data = input(provisioningAdminSchemas[action], body);
        return [
          data.name,
          data.mobile,
          data.existingCustomerId ?? null,
          ...emailArguments(data.email),
        ];
      }
      case "account.update": {
        const data = input(provisioningAdminSchemas[action], body);
        return [
          data.id,
          await this.version(data.id),
          data.name,
          ...emailArguments(data.email, true),
        ];
      }
      case "account.renewInvitation": {
        const { id } = input(provisioningAdminSchemas[action], body);
        const [invitation] = await this.runtime.$queryRaw<{ revision: number }[]>`
          SELECT revision FROM dbo.account_invitations
          WHERE user_id = ${id} AND state = N'CURRENT';
        `;
        return [id, await this.version(id), invitation?.revision ?? null];
      }
      case "account.deactivate":
      case "account.restorePendingActivation":
      case "account.reactivate": {
        if (action === "account.restorePendingActivation" && !accountExtensionsEnabled())
          throw new AuthorizationError("UNAVAILABLE");
        const { id } = input(provisioningAdminSchemas[action], body);
        return [id, await this.version(id)];
      }
      case "role.create": {
        const data = input(authorizationMutationSchemas[action], body);
        const titles = data.titleFa !== undefined || data.titleEn !== undefined;
        if (titles && !localizedRoleWritesEnabled()) throw new AuthorizationError("INVALID_INPUT");
        return [
          data.code,
          data.accountTypeId,
          data.label,
          normalizeBusinessText(data.label.normalize("NFC")),
          data.description,
          ...(titles ? [data.titleFa ?? null, data.titleEn ?? null] : []),
        ];
      }
      case "role.update":
      case "role.deactivate": {
        const { id } = input(authorizationMutationSchemas[action], body);
        const prior = await this.runtime.role.findUnique({
          where: { id },
          select: { active: true, label: true, normalizedName: true, description: true },
        });
        if (action === "role.deactivate") return [id, prior?.active ?? null];
        const data = input(authorizationMutationSchemas[action], body);
        if (data.expectedTitles && !localizedRoleWritesEnabled())
          throw new AuthorizationError("INVALID_INPUT");
        return [
          id,
          prior?.active ?? null,
          prior?.label ?? null,
          prior?.normalizedName ?? null,
          prior?.description ?? null,
          data.label,
          normalizeBusinessText(data.label.normalize("NFC")),
          data.description,
          ...(data.expectedTitles
            ? [
                data.titleFa !== undefined,
                data.titleFa ?? null,
                data.expectedTitles.titleFa,
                data.titleEn !== undefined,
                data.titleEn ?? null,
                data.expectedTitles.titleEn,
              ]
            : []),
        ];
      }
      case "assignment.userRoleGrant":
      case "assignment.userRoleRevoke": {
        const { userId, roleId } = input(authorizationMutationSchemas[action], body);
        const grant = action === "assignment.userRoleGrant";
        const active = grant
          ? undefined
          : await this.runtime.userRole.findFirst({
              where: { userId, roleId, revokedAt: null },
              select: { id: true },
            });
        return [userId, roleId, grant, active?.id ?? null];
      }
      case "assignment.rolePermissionGrant":
      case "assignment.rolePermissionRevoke": {
        const { roleId, permissionId } = input(authorizationMutationSchemas[action], body);
        const grant = action === "assignment.rolePermissionGrant";
        const active = grant
          ? undefined
          : await this.runtime.rolePermission.findFirst({
              where: { roleId, permissionId, revokedAt: null },
              select: { id: true },
            });
        return [roleId, permissionId, grant, active?.id ?? null];
      }
      case "account.superAdminUpdate": {
        const data = input(authorizationMutationSchemas[action], body);
        return [data.userId, await this.version(data.userId), data.value];
      }
    }
  }

  /** Reads only the protected account version through the restricted runtime login. */
  private async version(id: number) {
    const found = await this.runtime.user.findUnique({ where: { id }, select: { version: true } });
    return found?.version ?? null;
  }
}
