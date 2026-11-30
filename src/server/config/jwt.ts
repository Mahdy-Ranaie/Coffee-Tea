import "server-only";

import { z } from "zod";
import type { JoseJwtConfig } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { authenticationPolicy } from "@/server/config/authentication";

/** Read-only server environment used to load JWT issuance and verification settings. */
export type JwtEnvironment = Readonly<Record<string, string | undefined>>;

const keyId = z.string().regex(/^[A-Za-z0-9._-]{1,64}$/);
const pem = z
  .string()
  .trim()
  .min(1)
  .transform((value) => value.replace(/\\n/g, "\n"));

const environmentSchema = z.object({
  JWT_ISSUER: z.string().trim().min(1).max(256),
  JWT_AUDIENCE: z.string().trim().min(1).max(256),
  JWT_ACCESS_TOKEN_TTL: z
    .string()
    .regex(/^[1-9][0-9]*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(authenticationPolicy.accessSeconds))
    .default(authenticationPolicy.accessSeconds),
  JWT_ACTIVE_KEY_ID: keyId,
  JWT_PRIVATE_KEY: pem,
  JWT_PUBLIC_KEY: pem,
  JWT_PREVIOUS_PUBLIC_KEYS: z.string().default("{}"),
});

const previousPublicKeys = z.record(keyId, pem);

/**
 * Parses trusted key and token policy settings without exposing credential values.
 * @throws Error if required settings or the verification key map are invalid.
 */
export function readJwtConfiguration(env: JwtEnvironment): JoseJwtConfig {
  const result = environmentSchema.safeParse(env);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid JWT configuration for ${fields.join(", ")}.`);
  }
  const values = result.data;
  const previous = previousPublicKeys.safeParse(parsePreviousKeys(values.JWT_PREVIOUS_PUBLIC_KEYS));
  if (!previous.success || Object.hasOwn(previous.data, values.JWT_ACTIVE_KEY_ID)) {
    throw new Error("Invalid JWT_PREVIOUS_PUBLIC_KEYS configuration.");
  }

  return {
    issuer: values.JWT_ISSUER,
    audience: values.JWT_AUDIENCE,
    ttlSeconds: values.JWT_ACCESS_TOKEN_TTL,
    activeKeyId: values.JWT_ACTIVE_KEY_ID,
    privateKey: values.JWT_PRIVATE_KEY,
    publicKey: values.JWT_PUBLIC_KEY,
    previousPublicKeys: previous.data,
  };
}

function parsePreviousKeys(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    throw new Error("Invalid JWT_PREVIOUS_PUBLIC_KEYS configuration.");
  }
}
