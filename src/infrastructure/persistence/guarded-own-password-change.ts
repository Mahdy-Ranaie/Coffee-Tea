import "server-only";

import { z } from "zod";
import type { OwnPasswordChangeResult } from "@/application/dto/authentication";
import type { IAuthenticationSecrets } from "@/application/interfaces/authentication-security";
import type { GuardedTransaction } from "./guarded-transaction";
import {
  guardedReceiptResultSchema,
  type GuardedReceiptRequest,
} from "./guarded-receipt-repository";

/** Server-trusted receipt, validated session binding, rate buckets and exact password input. */
export type GuardedOwnPasswordChangeRequest = Omit<GuardedReceiptRequest, "procedureId"> & {
  actor: number;
  session: string;
  tokenExpiresAt: Date;
  sourceKey: Uint8Array;
  accountKey: Uint8Array;
  currentPassword: string;
  newPassword: string;
};

const denial = z
  .object({
    contract_version: z.literal(1),
    outcome: z.union([z.literal(2), z.literal(3)]),
    reason: z.enum([
      "UNAUTHENTICATED",
      "RATE_LIMITED",
      "CREDENTIAL_MISMATCH",
      "INVALID_INPUT",
      "EXPIRED",
      "CONFLICT",
    ]),
  })
  .strict();
const header = {
  contract_version: z.literal(1),
  outcome: z.literal(1),
  reason: z.literal("OK"),
  resource_id: z.int().positive(),
  resource_version: z.bigint().nonnegative(),
};
const verifierRow = z.object({ ...header, verifier: z.string().startsWith("$argon2id$") }).strict();
const completedRow = z.object(header).strict();

/** Maps protected outcomes without exposing a verifier, database error or receipt metadata. */
function denialResult(row: { reason: string }): OwnPasswordChangeResult {
  switch (row.reason) {
    case "RATE_LIMITED":
      return { ok: false, code: "RATE_LIMITED" };
    case "UNAUTHENTICATED":
      return { ok: false, code: "UNAUTHENTICATED" };
    case "CREDENTIAL_MISMATCH":
      return { ok: false, code: "INVALID_CREDENTIALS" };
    default:
      return { ok: false, code: "UNAVAILABLE" };
  }
}

/**
 * Runs both stages in one caller-owned serializable transaction. Only the server verifies
 * Argon2id material. SQL receives neither the current nor the proposed plaintext password.
 * A malformed or mismatched response throws to roll back the transaction.
 */
export async function guardedOwnPasswordChange(
  tx: GuardedTransaction,
  secrets: Pick<IAuthenticationSecrets, "verifyPassword" | "hashPassword">,
  call: GuardedOwnPasswordChangeRequest,
): Promise<OwnPasswordChangeResult> {
  const {
    requestId,
    issuedAtUtc,
    bindingDigest,
    requestDigest,
    keyVersion,
    actor,
    session,
    tokenExpiresAt,
    sourceKey,
    accountKey,
    currentPassword,
    newPassword,
  } = call;
  const read = z.tuple([z.union([verifierRow, denial, guardedReceiptResultSchema])]).safeParse(
    await tx.$queryRaw`
      DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
      DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${issuedAtUtc}, 126);
      EXEC guarded.ReadOwnPasswordVerifier @request_id, @issued_at, ${bindingDigest}, ${requestDigest}, ${keyVersion},
        ${actor}, ${session}, ${tokenExpiresAt}, ${sourceKey}, ${accountKey};
    `,
  );
  if (!read.success) throw new Error("Unexpected own-password verifier response.");
  const [before] = read.data;
  if (!("verifier" in before)) {
    if ("reconciled" in before && before.outcome === 1) {
      if (before.resource_id !== actor || before.resource_version === null)
        throw new Error("Own-password receipt does not match the session owner.");
      return { ok: true };
    }
    return denialResult(before);
  }
  if (before.resource_id !== actor)
    throw new Error("Own-password verifier does not match the session owner.");
  const verified = await secrets.verifyPassword(before.verifier, currentPassword);
  const replacement = verified ? await secrets.hashPassword(newPassword) : null;
  const write = z.tuple([z.union([completedRow, denial, guardedReceiptResultSchema])]).safeParse(
    await tx.$queryRaw`
      DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
      DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${issuedAtUtc}, 126);
      EXEC guarded.CompleteOwnPasswordChange @request_id, @issued_at, ${bindingDigest}, ${requestDigest}, ${keyVersion},
        ${actor}, ${session}, ${tokenExpiresAt}, ${before.resource_version}, ${verified}, ${replacement};
    `,
  );
  if (!write.success) throw new Error("Unexpected own-password completion response.");
  const [after] = write.data;
  if (after.outcome !== 1) return denialResult(after);
  if (
    !verified ||
    !("resource_id" in after) ||
    after.resource_id !== actor ||
    after.resource_version !== before.resource_version + 1n
  )
    throw new Error(
      "Own-password completion does not match the verified session and credential version.",
    );
  return { ok: true };
}
