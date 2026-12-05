import "server-only";

import { createHmac } from "node:crypto";
import type { GuardedReceiptRequest } from "@/infrastructure/persistence/guarded-receipt-repository";

/** JSON-compatible operation data with explicit representations for binary and bigint fields. */
export type GuardedCanonicalValue =
  | null
  | string
  | boolean
  | number
  | bigint
  | Uint8Array
  | readonly GuardedCanonicalValue[]
  | { readonly [name: string]: GuardedCanonicalValue };

/** Encodes approved primitive representations and preserves array order. */
function canonical(value: GuardedCanonicalValue): string {
  if (value === null || typeof value === "boolean" || typeof value === "string")
    return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("Invalid canonical guarded integer.");
    return JSON.stringify(value);
  }
  if (typeof value === "bigint") return JSON.stringify(value.toString());
  if (value instanceof Uint8Array) return JSON.stringify(Buffer.from(value).toString("hex"));
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  return (
    "{" +
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, field]) => JSON.stringify(name) + ":" + canonical(field))
      .join(",") +
    "}"
  );
}

/**
 * Constructs the original ADR-26 receipt envelope using the trusted versioned
 * receipt key. Callers must normalize inputs and resolve authority on the server
 * before calling, then retain the same envelope and candidate values for retries.
 * The timestamp is the original UTC database-compatible value, without an offset.
 */
export function digestGuardedRequest(
  key: Uint8Array,
  request: Pick<GuardedReceiptRequest, "requestId" | "issuedAtUtc" | "procedureId" | "keyVersion">,
  authority: GuardedCanonicalValue,
  operation: GuardedCanonicalValue,
): GuardedReceiptRequest {
  if (key.byteLength !== 32) throw new Error("Invalid guarded receipt key length.");
  const { requestId, issuedAtUtc, procedureId, keyVersion } = request;
  const issuedAt = issuedAtUtc + "Z";
  const digest = (domain: string, value: GuardedCanonicalValue) =>
    createHmac("sha256", key).update(domain).update("\0").update(canonical(value)).digest();
  const bindingDigest = digest("db-access-002/binding/v1", {
    authority,
    issuedAt,
    procedureId,
    requestId,
  });
  const requestDigest = digest("db-access-002/request/v1", {
    bindingDigest,
    issuedAt,
    keyVersion,
    operation,
    procedureId,
    requestId,
  });
  return { requestId, issuedAtUtc, procedureId, keyVersion, bindingDigest, requestDigest };
}
