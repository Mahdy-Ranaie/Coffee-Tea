import "server-only";

import { z } from "zod";
import { provisioningAdminSchemas } from "@/application/validation/provisioning";
import {
  guardedReceiptResultSchema,
  guardedRequestEnvelope,
  type GuardedReceiptRequest,
  type GuardedReceiptResult,
} from "./guarded-receipt-repository";
import type { GuardedSessionBinding } from "./guarded-session-repository";
import type { GuardedTransaction } from "./guarded-transaction";

/** Provisioning operation chosen by the trusted server with a verified staff session. */
export type GuardedProvisioningRequest = Omit<GuardedReceiptRequest, "procedureId"> & {
  actor: GuardedSessionBinding;
} & (
    | {
        action: "account.provisionStaff";
        input: { name: string; mobile: string; roleIds: number[] };
      }
    | {
        action: "account.provisionCustomer";
        input: { name: string; mobile: string; existingCustomerId?: number };
      }
  );

/** A new account and invitation, a redacted receipt, or a business rejection. */
export type GuardedProvisioningResult =
  | {
      contract_version: 1;
      outcome: 1;
      reason: "OK";
      resource_id: number;
      resource_version: bigint;
      invitation_revision: number;
      customer_id?: number;
    }
  | { contract_version: 1; outcome: 3; reason: "FORBIDDEN" }
  | GuardedReceiptResult;

const id = z.int().positive().max(2147483647);
const envelope = guardedRequestEnvelope.extend({
  actor: z.object({ accountId: id, sessionReference: z.string().min(1).max(64) }),
});
const requestSchema = z.discriminatedUnion("action", [
  envelope.extend({
    action: z.literal("account.provisionStaff"),
    input: provisioningAdminSchemas["account.provisionStaff"],
  }),
  envelope.extend({
    action: z.literal("account.provisionCustomer"),
    input: provisioningAdminSchemas["account.provisionCustomer"],
  }),
]);
const applied = {
  contract_version: z.literal(1),
  outcome: z.literal(1),
  reason: z.literal("OK"),
  resource_id: id,
  resource_version: z.bigint().nonnegative(),
  invitation_revision: id,
};
const forbidden = z
  .object({
    contract_version: z.literal(1),
    outcome: z.literal(3),
    reason: z.literal("FORBIDDEN"),
  })
  .strict();

/**
 * Submits GWP-001 or GWP-002 on the caller's serializable transaction.
 * The procedures validate the persisted actor session and delegated authority
 * and atomically create the account, assignments, invitation and audit.
 * The caller commits applied outcomes and rolls back business rejections.
 * Invalid inputs and unexpected result shapes throw for rollback.
 */
export async function provisionGuardedAccount(
  transaction: GuardedTransaction,
  request: GuardedProvisioningRequest,
): Promise<GuardedProvisioningResult> {
  const parsed = requestSchema.safeParse(request);
  if (!parsed.success) throw new Error("Invalid guarded provisioning request.");
  const { action, input, actor, requestId, issuedAtUtc, bindingDigest, requestDigest, keyVersion } =
    parsed.data;
  const rows =
    action === "account.provisionStaff"
      ? await transaction.$queryRaw`
      DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
      DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${issuedAtUtc}, 126);
      EXEC guarded.ProvisionStaff @request_id, @issued_at, ${bindingDigest}, ${requestDigest}, ${keyVersion},
        ${actor.accountId}, ${actor.sessionReference}, ${input.name}, ${input.mobile}, ${JSON.stringify(input.roleIds)};
    `
      : await transaction.$queryRaw`
      DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
      DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${issuedAtUtc}, 126);
      EXEC guarded.ProvisionCustomer @request_id, @issued_at, ${bindingDigest}, ${requestDigest}, ${keyVersion},
        ${actor.accountId}, ${actor.sessionReference}, ${input.name}, ${input.mobile}, ${input.existingCustomerId ?? null};
    `;
  const fresh =
    action === "account.provisionStaff"
      ? z.object(applied).strict()
      : z.object({ ...applied, customer_id: id }).strict();
  const result = z.tuple([z.union([fresh, forbidden, guardedReceiptResultSchema])]).safeParse(rows);
  if (!result.success) throw new Error("Unexpected guarded provisioning result contract.");
  return result.data[0];
}
