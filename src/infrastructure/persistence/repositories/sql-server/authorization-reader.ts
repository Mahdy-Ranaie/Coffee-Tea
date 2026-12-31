import "server-only";

import type { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import type {
  AuthorizationSnapshot,
  IAuthorizationReader,
} from "@/application/interfaces/authorization-repository";
import { UserStatus } from "@/domain/entities/status";
import type { Locale } from "@/lib/preferences";
import { selectLocalizedTitleFields } from "./localized-title";

const deltaSchema = z.object({
  resourceId: z.int().positive().optional(),
  reason: z.string().optional(),
  before: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  after: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

/**
 * Projects the current occurrence for each pair for the legacy read contract.
 * The database retains every occurrence and active assignments take precedence.
 */
function currentAssignments<T extends { revokedAt: Date | null }>(
  rows: readonly T[],
  key: (row: T) => string,
): T[] {
  const current = new Map<string, T>();
  for (const row of rows) {
    const pair = key(row);
    const prior = current.get(pair);
    if (prior?.revokedAt === null && row.revokedAt === null) {
      throw new Error("Duplicate active authorization assignment.");
    }
    if (prior === undefined || row.revokedAt === null) current.set(pair, row);
  }
  return [...current.values()];
}

/** Provides a consistent read-only snapshot for existing authorization services. */
export class SqlServerAuthorizationReader implements IAuthorizationReader {
  /**
   * Receives the verified runtime Prisma client and original synthetic
   * IDs used by the legacy read contract. The IDs do not authorize any action.
   */
  constructor(
    private readonly client: Pick<PrismaClient, "$transaction">,
    private readonly baselineAccountIds: ReadonlySet<number>,
  ) {}

  /** @inheritDoc */
  read(permissionTitleLocale?: Locale, includeAudit = true): Promise<AuthorizationSnapshot> {
    return this.client.$transaction(
      (transaction) => this.readOnTransaction(transaction, permissionTitleLocale, includeAudit),
      {
        isolationLevel: "Serializable",
      },
    );
  }

  /** Reads the current grant graph on an existing transaction. */
  async readOnTransaction(
    transaction: Prisma.TransactionClient,
    permissionTitleLocale?: Locale,
    includeAudit = true,
  ): Promise<AuthorizationSnapshot> {
    const [accounts, roles, permissions, userRoles, rolePermissions, actions] = await Promise.all([
      transaction.user.findMany({
        orderBy: { id: "asc" },
        select: {
          id: true,
          name: true,
          mobile: true,
          customerId: true,
          accountTypeId: true,
          status: true,
          verifiedMobileAt: true,
          isSuperAdmin: true,
        },
      }),
      transaction.role.findMany({
        select: {
          id: true,
          code: true,
          label: true,
          description: true,
          accountTypeId: true,
          active: true,
        },
        orderBy: { id: "asc" },
      }),
      transaction.permission.findMany({
        select: {
          id: true,
          code: true,
          label: true,
          description: true,
          active: true,
          typeRef: { select: { isActive: true, code: true } },
          ...selectLocalizedTitleFields(permissionTitleLocale),
        },
        orderBy: { id: "asc" },
      }),
      transaction.userRole.findMany({ orderBy: [{ grantedAt: "desc" }, { id: "desc" }] }),
      transaction.rolePermission.findMany({
        orderBy: [{ grantedAt: "desc" }, { id: "desc" }],
      }),
      transaction.trustedAction.findMany({
        select: { code: true, permissionId: true, active: true },
        orderBy: { id: "asc" },
      }),
    ]);
    return {
      accounts: accounts.map(
        ({
          id,
          name,
          mobile,
          accountTypeId,
          customerId,
          isSuperAdmin,
          status,
          verifiedMobileAt,
        }) => ({
          id,
          name,
          mobile,
          accountTypeId,
          customerId: customerId ?? undefined,
          isSuperAdmin,
          status: UserStatus.fromCode(status).code,
          origin: this.baselineAccountIds.has(id) ? "fixture" : "provisioned",
          verifiedMobileAt: verifiedMobileAt?.getTime(),
        }),
      ),
      roles: roles.map(({ id, code, label, description, accountTypeId, active }) => ({
        id,
        code,
        label,
        description,
        accountTypeId,
        isActive: active,
      })),
      permissions: permissions.map(
        ({ id, code, label, description, active, typeRef, ...titles }) => ({
          id,
          code,
          label,
          description,
          isActive: active && typeRef.isActive,
          typeCode: typeRef.code,
          ...(permissionTitleLocale ? { titles } : {}),
        }),
      ),
      userRoles: currentAssignments(userRoles, ({ userId, roleId }) => `${userId}:${roleId}`).map(
        ({ id, userId, roleId, grantedAt, revokedAt }) => ({
          id,
          userId,
          roleId,
          assignedAt: grantedAt.toISOString(),
          revokedAt: revokedAt?.toISOString() ?? null,
        }),
      ),
      rolePermissions: currentAssignments(
        rolePermissions,
        ({ roleId, permissionId }) => `${roleId}:${permissionId}`,
      ).map(({ id, roleId, permissionId, grantedAt, revokedAt }) => ({
        id,
        roleId,
        permissionId,
        assignedAt: grantedAt.toISOString(),
        revokedAt: revokedAt?.toISOString() ?? null,
      })),
      actions: actions.map(({ code, permissionId, active }) => ({
        code,
        permissionId,
        isActive: active,
      })),
      audit: includeAudit ? await this.readAuditOnTransaction(transaction) : [],
    };
  }

  /** Loads explicit redacted audit fields, restricted to the authorized page when supplied. */
  async readAuditOnTransaction(transaction: Prisma.TransactionClient, ids?: number[]) {
    if (ids?.length === 0) return [];
    const audit = await transaction.authorizationAudit.findMany({
      where: ids ? { id: { in: ids } } : undefined,
      select: {
        id: true,
        actorId: true,
        targetId: true,
        actionCode: true,
        outcome: true,
        occurredAt: true,
        safeDelta: true,
      },
      orderBy: { id: "asc" },
    });
    return audit.map(({ id, actorId, targetId, actionCode, outcome, occurredAt, safeDelta }) => {
      const delta = safeDelta === null ? {} : deltaSchema.parse(JSON.parse(safeDelta));
      return {
        id,
        actorId,
        resourceId: delta.resourceId ?? targetId,
        action: actionCode,
        at: occurredAt.toISOString(),
        outcome: z.enum(["applied", "rejected"]).parse(outcome.toLowerCase()),
        reason: delta.reason,
        before: delta.before,
        after: delta.after,
      };
    });
  }
}
