import "server-only";

import { z } from "zod";
import { AccountType } from "../../domain/entities/account";
import type { GuardedTransaction } from "./guarded-transaction";

/** Subject and session reference extracted by the server from a verified access token. */
export interface GuardedSessionBinding {
  accountId: number;
  sessionReference: string;
}

/** Current, eligible session projection from GWP-009, with expiry in epoch milliseconds. */
export interface GuardedSession {
  accountId: number;
  accountType: AccountType;
  sessionReference: string;
  expiresAt: number;
}

const bindingSchema = z.object({
  accountId: z.int().positive().max(2147483647),
  sessionReference: z.string().min(1).max(64),
});

const resultSchema = z.union([
  z
    .object({
      contract_version: z.literal(1),
      outcome: z.literal(3),
      reason: z.literal("UNAUTHENTICATED"),
    })
    .strict(),
  z
    .object({
      contract_version: z.literal(1),
      outcome: z.literal(1),
      reason: z.literal("OK"),
      resource_id: bindingSchema.shape.accountId,
      type_code: z.enum(AccountType),
      session_reference: bindingSchema.shape.sessionReference,
      expires_at: z.date(),
    })
    .strict(),
]);

/**
 * Resolves the verified subject and reference on the caller's Guarded Writer
 * transaction. SQL checks account eligibility, session binding, revocation and expiry.
 * Returns undefined for an unauthenticated result. Throws for invalid input,
 * database errors or a result that violates the approved contract.
 */
export async function resolveGuardedSession(
  transaction: GuardedTransaction,
  binding: GuardedSessionBinding,
): Promise<GuardedSession | undefined> {
  const parsed = bindingSchema.safeParse(binding);
  if (!parsed.success) throw new Error("Invalid guarded session binding.");

  const { accountId, sessionReference } = parsed.data;
  const rows = await transaction.$queryRaw`
    EXEC guarded.ResolveSession @actor = ${accountId}, @session = ${sessionReference};
  `;
  const result = z.tuple([resultSchema]).safeParse(rows);
  if (!result.success) throw new Error("Unexpected guarded session result contract.");

  const [session] = result.data;
  if (session.outcome === 3) return undefined;
  if (session.resource_id !== accountId || session.session_reference !== sessionReference) {
    throw new Error("Guarded session result does not match the verified binding.");
  }
  return {
    accountId: session.resource_id,
    accountType: session.type_code,
    sessionReference: session.session_reference,
    expiresAt: session.expires_at.getTime(),
  };
}
