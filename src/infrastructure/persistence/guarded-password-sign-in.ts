import "server-only";

import { z } from "zod";
import type { IAuthenticationSecrets } from "@/application/interfaces/authentication-security";
import { passwordLoginSchema } from "@/application/validation/authentication";
import {
  guardedReceiptResultSchema,
  guardedRequestEnvelope,
  type GuardedReceiptRequest,
  type GuardedReceiptResult,
} from "./guarded-receipt-repository";
import type { GuardedTransaction } from "./guarded-transaction";

/** Trusted request. Digests bind the original request, source and candidate session. */
export interface GuardedPasswordSignInRequest extends Omit<GuardedReceiptRequest, "procedureId"> {
  mobile: string;
  password: string;
  mobileDigest: Uint8Array;
  sourceDigest: Uint8Array;
  sessionReference: string;
  successorDigest: Uint8Array;
}

/** A newly created session or a redacted result that cannot supply fresh credentials. */
export type GuardedPasswordSignInResult =
  | {
      contract_version: 1;
      outcome: 1;
      reason: "OK";
      resource_id: number;
      session_reference: string;
      expires_at: Date;
    }
  | { contract_version: 1; outcome: 2; reason: "UNAUTHENTICATED" | "RATE_LIMITED" }
  | GuardedReceiptResult;

const digest = guardedRequestEnvelope.shape.requestDigest;
const accountId = z.int().positive().max(2147483647);
const sessionReference = z.string().min(1).max(64);
const requestSchema = guardedRequestEnvelope.extend({
  ...passwordLoginSchema.shape,
  mobileDigest: digest,
  sourceDigest: digest,
  sessionReference,
  successorDigest: digest,
});
const verifierSchema = z
  .object({
    contract_version: z.literal(1),
    outcome: z.literal(1),
    reason: z.literal("OK"),
    resource_id: accountId.nullable(),
    verifier: z.string().startsWith("$argon2id$").nullable(),
    resource_version: z.bigint().nonnegative().nullable(),
    locked_until: z.date().nullable(),
    source_count: z.int().nonnegative().nullable(),
    window_ends_at: z.date().nullable(),
  })
  .strict();
const resultSchema: z.ZodType<GuardedPasswordSignInResult> = z.union([
  z
    .object({
      contract_version: z.literal(1),
      outcome: z.literal(1),
      reason: z.literal("OK"),
      resource_id: accountId,
      session_reference: sessionReference,
      expires_at: z.date(),
    })
    .strict(),
  z
    .object({
      contract_version: z.literal(1),
      outcome: z.literal(2),
      reason: z.enum(["UNAUTHENTICATED", "RATE_LIMITED"]),
    })
    .strict(),
  guardedReceiptResultSchema,
]);

/**
 * Runs GWP-010 and GWP-011 on the same caller-owned serializable transaction.
 * The server verifies Argon2id material and sends only the bound result to SQL.
 * A fresh success or a recorded security outcome must commit before publication.
 * A driver error or incompatible row throws so the caller can roll back.
 */
export async function guardedPasswordSignIn(
  transaction: GuardedTransaction,
  secrets: Pick<IAuthenticationSecrets, "verifyPassword">,
  dummyPasswordHash: string,
  request: GuardedPasswordSignInRequest,
): Promise<GuardedPasswordSignInResult> {
  const parsed = requestSchema.safeParse(request);
  if (!parsed.success) throw new Error("Invalid guarded password sign-in request.");
  const {
    requestId,
    issuedAtUtc,
    bindingDigest,
    requestDigest,
    keyVersion,
    mobile,
    password,
    mobileDigest,
    sourceDigest,
    sessionReference: session,
    successorDigest,
  } = parsed.data;
  const lookup = await transaction.$queryRaw`
    DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
    EXEC guarded.ReadPasswordVerifier ${mobile}, ${sourceDigest}, ${mobileDigest}, @request_id;
  `;
  const verifier = z.tuple([verifierSchema]).safeParse(lookup);
  if (!verifier.success) throw new Error("Unexpected guarded password verifier contract.");
  const [row] = verifier.data;
  const matched = await secrets.verifyPassword(row.verifier ?? dummyPasswordHash, password);
  const verified =
    row.verifier !== null && row.resource_id !== null && row.resource_version !== null && matched;
  const rows = await transaction.$queryRaw`
    DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
    DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${issuedAtUtc}, 126);
    EXEC guarded.CompletePasswordSignIn @request_id, @issued_at, ${bindingDigest}, ${requestDigest}, ${keyVersion},
      ${mobile}, ${mobileDigest}, ${sourceDigest}, ${row.resource_id}, ${row.resource_version},
      ${verified}, ${session}, ${successorDigest};
  `;
  const result = z.tuple([resultSchema]).safeParse(rows);
  if (!result.success) throw new Error("Unexpected guarded password sign-in result contract.");
  const [outcome] = result.data;
  if (
    "session_reference" in outcome &&
    (!verified || outcome.resource_id !== row.resource_id || outcome.session_reference !== session)
  ) {
    throw new Error("Guarded sign-in result does not match the verified binding.");
  }
  return outcome;
}
