import "server-only";

import { z } from "zod";
import {
  guardedReceiptResultSchema,
  guardedRequestEnvelope,
  type GuardedReceiptRequest,
  type GuardedReceiptResult,
} from "./guarded-receipt-repository";
import type { GuardedSessionBinding } from "./guarded-session-repository";
import type { GuardedTransaction } from "./guarded-transaction";

/** Server-held GWP-017 request bound to a refresh digest, a verified session or both. */
export type GuardedRevocationRequest = Omit<GuardedReceiptRequest, "procedureId"> &
  (
    | { refreshDigest: Uint8Array; session?: GuardedSessionBinding }
    | { refreshDigest?: undefined; session: GuardedSessionBinding }
  ) & { action: "logout" | "revoke" };

/** Outcome from the guarded writer. The caller owns transaction commit or rollback. */
export type GuardedRevocationResult =
  | GuardedReceiptResult
  | {
      contract_version: 1;
      outcome: 1;
      reason: "OK";
    };

const requestSchema = guardedRequestEnvelope
  .extend({
    refreshDigest: guardedRequestEnvelope.shape.requestDigest.optional(),
    session: z
      .object({
        accountId: z.int().positive().max(2147483647),
        sessionReference: z.string().min(1).max(64),
      })
      .optional(),
    action: z.enum(["logout", "revoke"]),
  })
  .refine(({ refreshDigest, session }) => refreshDigest !== undefined || session !== undefined);

const resultSchema = z.union([
  z
    .object({ contract_version: z.literal(1), outcome: z.literal(1), reason: z.literal("OK") })
    .strict(),
  guardedReceiptResultSchema,
]);

/**
 * Submits only server-derived proof to GWP-017 on the caller's serializable
 * transaction. Refresh-only logout passes null actor fields. SQL retains
 * responsibility for binding revocation and committing it with audit and receipt.
 * Throws on invalid input, a driver error, or an unexpected result contract.
 */
export async function revokeGuardedSession(
  transaction: GuardedTransaction,
  request: GuardedRevocationRequest,
): Promise<GuardedRevocationResult> {
  const parsed = requestSchema.safeParse(request);
  if (!parsed.success) throw new Error("Invalid guarded session revocation request.");

  const {
    requestId,
    issuedAtUtc,
    bindingDigest,
    requestDigest,
    keyVersion,
    refreshDigest,
    session,
    action,
  } = parsed.data;
  const rows = await transaction.$queryRaw`
    DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
    DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${issuedAtUtc}, 126);
    DECLARE @token varbinary(32) = CONVERT(varbinary(32), ${refreshDigest ?? null});
    EXEC guarded.RevokeSession @request_id, @issued_at, ${bindingDigest}, ${requestDigest}, ${keyVersion},
      @token = @token, @actor = ${session?.accountId ?? null},
      @actor_session = ${session?.sessionReference ?? null}, @logout = ${action === "logout"};
  `;
  const result = z.tuple([resultSchema]).safeParse(rows);
  if (!result.success) throw new Error("Unexpected guarded session revocation result contract.");
  return result.data[0];
}
