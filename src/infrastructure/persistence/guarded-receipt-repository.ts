import "server-only";

import { z } from "zod";
import type { GuardedTransaction } from "./guarded-transaction";

/**
 * Original server-generated receipt envelope retained for reconciliation.
 * The timestamp is the original UTC DATETIME2 text, with no offset conversion.
 */
export interface GuardedReceiptRequest {
  requestId: string;
  issuedAtUtc: string;
  procedureId: number;
  bindingDigest: Uint8Array;
  requestDigest: Uint8Array;
  keyVersion: number;
}

/** Prisma interactive-transaction surface of the server-only Guarded Writer client. */
export interface GuardedReceiptClient {
  /** Runs reconciliation on its own transaction client after an uncertain commit. */
  $transaction<T>(
    work: (transaction: GuardedTransaction) => Promise<T>,
    options: { isolationLevel: "Serializable" },
  ): Promise<T>;
}

/** Validation shared by guarded write calls and their receipt reconciliation. */
export const guardedRequestEnvelope = z.object({
  requestId: z.uuid(),
  issuedAtUtc: z.iso
    .datetime({ local: true })
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,7})?$/),
  bindingDigest: z.instanceof(Uint8Array).refine((value) => value.byteLength === 32),
  requestDigest: z.instanceof(Uint8Array).refine((value) => value.byteLength === 32),
  keyVersion: z.int().min(1).max(32767),
});

/** Exact procedure identities supported by guarded receipt reconciliation. */
export const guardedReceiptProcedureIdSchema = z.union([
  z.int().min(1).max(8),
  z.literal(11),
  z.literal(12),
  z.int().min(14).max(23),
  z.literal(27),
  z.int().min(28).max(54),
]);

const requestSchema = guardedRequestEnvelope.extend({
  procedureId: guardedReceiptProcedureIdSchema,
});

/** Redacted GWP-025 result. A rejected lookup does not establish an earlier commit. */
export type GuardedReceiptResult =
  | {
      contract_version: 1;
      outcome: 3;
      reason: "INVALID_INPUT" | "EXPIRED" | "CONFLICT" | "NOT_FOUND";
    }
  | {
      contract_version: 1;
      outcome: 1 | 2 | 3;
      reason:
        | "OK"
        | "INVALID_INPUT"
        | "EXPIRED"
        | "CONFLICT"
        | "NOT_FOUND"
        | "UNAUTHENTICATED"
        | "FORBIDDEN"
        | "REPLAY"
        | "RATE_LIMITED";
      reconciled: true;
      resource_id: number | null;
      resource_version: bigint | null;
    };

/** Validates the redacted versioned result shared by reconciliation and guarded writes. */
export const guardedReceiptResultSchema: z.ZodType<GuardedReceiptResult> = z.union([
  z
    .object({
      contract_version: z.literal(1),
      outcome: z.literal(3),
      reason: z.enum(["INVALID_INPUT", "EXPIRED", "CONFLICT", "NOT_FOUND"]),
    })
    .strict(),
  z
    .object({
      contract_version: z.literal(1),
      outcome: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      reason: z.enum([
        "OK",
        "INVALID_INPUT",
        "EXPIRED",
        "CONFLICT",
        "NOT_FOUND",
        "UNAUTHENTICATED",
        "FORBIDDEN",
        "REPLAY",
        "RATE_LIMITED",
      ]),
      reconciled: z.literal(true),
      resource_id: z.int().positive().max(2147483647).nullable(),
      resource_version: z.bigint().nonnegative().nullable(),
    })
    .strict(),
]);

/**
 * Reads a receipt using the original trusted request after an uncertain commit.
 * The server supplies the restricted Guarded Writer client. Reconciliation
 * runs in a fresh serializable transaction and rechecks the binding and deadline.
 * Throws on invalid input, driver failure, or an unexpected result contract.
 */
export async function readGuardedReceipt(
  client: GuardedReceiptClient,
  request: GuardedReceiptRequest,
): Promise<GuardedReceiptResult> {
  const parsed = requestSchema.safeParse(request);
  if (!parsed.success) throw new Error("Invalid guarded receipt request.");

  const { requestId, issuedAtUtc, procedureId, bindingDigest, requestDigest, keyVersion } =
    parsed.data;
  return client.$transaction(
    async (transaction) => {
      const rows = await transaction.$queryRaw`
    DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
    DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${issuedAtUtc}, 126);
    EXEC guarded.ReadOperationReceipt @request_id, @issued_at, ${procedureId},
      ${bindingDigest}, ${requestDigest}, ${keyVersion};
  `;
      const receipt = z.tuple([guardedReceiptResultSchema]).safeParse(rows);
      if (!receipt.success) throw new Error("Unexpected guarded receipt result contract.");
      return receipt.data[0];
    },
    { isolationLevel: "Serializable" },
  );
}
