import "server-only";

import { z } from "zod";
import {
  guardedReceiptResultSchema,
  guardedRequestEnvelope,
  type GuardedReceiptRequest,
  type GuardedReceiptResult,
} from "./guarded-receipt-repository";

import type { GuardedTransaction } from "./guarded-transaction";

/** Original GWP-016 request with the server-derived presented and successor digests. */
export interface GuardedRefreshRequest extends Omit<GuardedReceiptRequest, "procedureId"> {
  presentedDigest: Uint8Array;
  successorDigest: Uint8Array;
}

/** Fresh rotation, recorded security denial, or redacted recovery of a prior outcome. */
export type GuardedRefreshResult =
  | {
      contract_version: 1;
      outcome: 1;
      reason: "OK";
      resource_id: number;
      session_reference: string;
      expires_at: Date;
    }
  | { contract_version: 1; outcome: 2; reason: "UNAUTHENTICATED" | "REPLAY" }
  | GuardedReceiptResult;

const digest = guardedRequestEnvelope.shape.requestDigest;
const requestSchema = guardedRequestEnvelope.extend({
  presentedDigest: digest,
  successorDigest: digest,
});
const resultSchema: z.ZodType<GuardedRefreshResult> = z.union([
  z
    .object({
      contract_version: z.literal(1),
      outcome: z.literal(1),
      reason: z.literal("OK"),
      resource_id: z.int().positive().max(2147483647),
      session_reference: z.string().min(1).max(64),
      expires_at: z.date(),
    })
    .strict(),
  z
    .object({
      contract_version: z.literal(1),
      outcome: z.literal(2),
      reason: z.enum(["UNAUTHENTICATED", "REPLAY"]),
    })
    .strict(),
  guardedReceiptResultSchema,
]);

/**
 * Executes GWP-016 on the caller's serializable transaction. A replay outcome
 * commits the revocation and evidence before the caller returns a denial.
 * A redacted receipt supplies no successor token. Driver and contract errors
 * throw for rollback without returning token or digest values.
 */
export async function rotateGuardedRefresh(
  transaction: GuardedTransaction,
  request: GuardedRefreshRequest,
): Promise<GuardedRefreshResult> {
  const parsed = requestSchema.safeParse(request);
  if (!parsed.success) throw new Error("Invalid guarded refresh request.");
  const {
    requestId,
    issuedAtUtc,
    bindingDigest,
    requestDigest,
    keyVersion,
    presentedDigest,
    successorDigest,
  } = parsed.data;
  const rows = await transaction.$queryRaw`
    DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
    DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${issuedAtUtc}, 126);
    EXEC guarded.RotateRefresh @request_id, @issued_at, ${bindingDigest}, ${requestDigest}, ${keyVersion},
      ${presentedDigest}, ${successorDigest};
  `;
  const result = z.tuple([resultSchema]).safeParse(rows);
  if (!result.success) throw new Error("Unexpected guarded refresh result contract.");
  return result.data[0];
}
