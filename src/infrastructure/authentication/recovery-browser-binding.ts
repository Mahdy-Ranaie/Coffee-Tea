import "server-only";

import { createHmac } from "node:crypto";
import { z } from "zod";

/** Recovery challenge context retained by the server in the requesting browser. */
export interface RecoveryBrowserContext {
  challengeReference: string;
  nonce: string;
  keyVersion: number;
}

const contextSchema = z.object({
  challengeReference: z.string().min(1).max(64),
  nonce: z.base64url().length(43),
  keyVersion: z.int().min(1).max(32767),
});

/**
 * Computes the F12 recovery browser binding using the original challenge and
 * the configured key version. A missing or invalid key fails closed. The raw
 * nonce and key stay on the server side and are never passed to SQL.
 */
export function digestRecoveryBrowserBinding(
  context: RecoveryBrowserContext,
  keys: ReadonlyMap<number, Uint8Array>,
): Uint8Array {
  const parsed = contextSchema.safeParse(context);
  if (!parsed.success) throw new Error("Invalid recovery browser context.");
  const { challengeReference, nonce, keyVersion } = parsed.data;
  const key = keys.get(keyVersion);
  if (key?.byteLength !== 32) throw new Error("Recovery browser binding key is unavailable.");
  return createHmac("sha256", key)
    .update("db-access-003/recovery-browser-binding/v1")
    .update("\0")
    .update(JSON.stringify({ challengeReference, nonce, purpose: "recovery" }))
    .digest();
}
