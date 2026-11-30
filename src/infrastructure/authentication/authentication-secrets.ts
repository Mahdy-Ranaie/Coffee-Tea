import "server-only";

import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { argon2id, hash, verify } from "argon2";
import type { IAuthenticationSecrets } from "@/application/interfaces/authentication-security";
import passwordPolicy from "./password-policy.json";

const passwordOptions = { ...passwordPolicy, type: argon2id };

/** Builds a server-only cryptographic adapter using an independent 256-bit OTP verifier key. */
export function createAuthenticationSecrets(otpKey: Uint8Array): IAuthenticationSecrets {
  if (otpKey.byteLength < 32) throw new Error("OTP verifier key must be at least 32 bytes.");
  const key = Buffer.from(otpKey);
  return {
    hashPassword: (password) => hash(password, passwordOptions),
    verifyPassword: (encoded, password) =>
      encoded.startsWith("$argon2id$") ? verify(encoded, password) : Promise.resolve(false),
    opaqueToken: () => randomBytes(32).toString("base64url"),
    tokenHash: (token) => createHash("sha256").update(token).digest("hex"),
    otp: (digits) => String(randomInt(10 ** digits)).padStart(digits, "0"),
    otpDigest: (parts) => createHmac("sha256", key).update(JSON.stringify(parts)).digest("hex"),
    matchesDigest(actual, expected) {
      const actualBytes = Buffer.from(actual, "hex");
      const expectedBytes = Buffer.from(expected, "hex");
      return (
        actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes)
      );
    },
  };
}
