/**
 * Provides access-token issuance and verification.
 * @module session-authentication
 */

import "server-only";

import { SignJWT, importPKCS8, importSPKI, jwtVerify } from "jose";
import { z } from "zod";
import { InvalidAccessTokenError } from "@/application/errors/invalid-access-token";
import type {
  AccessTokenClaims,
  IJwtTokenService,
  VerifiedAccessTokenClaims,
} from "@/application/interfaces/jwt-token-service";

const algorithm = "RS256";
const tokenType = "product-flow-access+jwt";
const minimumModulusLength = 2048;
const maximumTokenLength = 8192;
const requiredClaims = ["sub", "sid", "iss", "aud", "iat", "exp", "jti"];
const untrustedKeyHeaders = ["jku", "jwk", "x5u", "x5c", "x5t", "x5t#S256"];

const identifier = z
  .string()
  .min(1)
  .max(256)
  .refine((value) => value.trim().length > 0);
const subjectClaims = z.object({ sub: identifier, sid: identifier });
const verifiedClaims = subjectClaims.extend({
  iss: z.string().min(1),
  aud: z.string().min(1),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().nonnegative(),
  jti: identifier,
});

/** Trusted key material and issuance settings supplied from the server environment. */
export type JoseJwtConfig = {
  issuer: string;
  audience: string;
  ttlSeconds: number;
  activeKeyId: string;
  privateKey: string;
  publicKey: string;
  previousPublicKeys: Record<string, string>;
};

/** Issuer, audience, lifetime and active key identifier used for each issued token. */
type TokenPolicy = Pick<JoseJwtConfig, "issuer" | "audience" | "ttlSeconds" | "activeKeyId">;

/**
 * JOSE adapter that signs RS256 access tokens and resolves verification keys from a trusted local map.
 * @serviceId session-authentication
 */
class JoseJwtTokenService implements IJwtTokenService {
  constructor(
    private readonly policy: TokenPolicy,
    private readonly signingKey: CryptoKey,
    private readonly verificationKeys: ReadonlyMap<string, CryptoKey>,
  ) {}

  /** {@inheritDoc application/interfaces/jwt-token-service!IJwtTokenService#signAccessToken} */
  async signAccessToken(claims: AccessTokenClaims) {
    const { sub, sid } = subjectClaims.parse(claims);
    const issuedAt = Math.floor(Date.now() / 1000);
    return new SignJWT({ sid })
      .setProtectedHeader({ alg: algorithm, typ: tokenType, kid: this.policy.activeKeyId })
      .setSubject(sub)
      .setIssuer(this.policy.issuer)
      .setAudience(this.policy.audience)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + this.policy.ttlSeconds)
      .setJti(crypto.randomUUID())
      .sign(this.signingKey);
  }

  /** {@inheritDoc application/interfaces/jwt-token-service!IJwtTokenService#verifyAccessToken} */
  async verifyAccessToken(token: string): Promise<VerifiedAccessTokenClaims> {
    try {
      if (token.length > maximumTokenLength) throw new InvalidAccessTokenError();
      const { payload } = await jwtVerify(
        token,
        (header) => {
          // Resolve the key only from local configuration.
          if (
            typeof header.kid !== "string" ||
            untrustedKeyHeaders.some((field) => Object.hasOwn(header, field))
          ) {
            throw new InvalidAccessTokenError();
          }
          const key = this.verificationKeys.get(header.kid);
          if (!key) throw new InvalidAccessTokenError();
          return key;
        },
        {
          algorithms: [algorithm],
          typ: tokenType,
          issuer: this.policy.issuer,
          audience: this.policy.audience,
          requiredClaims,
          maxTokenAge: this.policy.ttlSeconds,
        },
      );

      const claims = verifiedClaims.parse(payload);
      const lifetime = claims.exp - claims.iat;
      if (lifetime <= 0 || lifetime > this.policy.ttlSeconds) throw new InvalidAccessTokenError();
      return claims;
    } catch {
      throw new InvalidAccessTokenError();
    }
  }
}

/** Rejects RSA keys below the configured minimum modulus size. */
function ensureStrongRsaKey(key: CryptoKey) {
  const modulusLength = "modulusLength" in key.algorithm ? key.algorithm.modulusLength : undefined;
  if (typeof modulusLength !== "number" || modulusLength < minimumModulusLength) {
    throw new Error("RSA keys must have a modulus of at least 2048 bits.");
  }
  return key;
}

/**
 * Imports trusted keys and verifies that the active public key matches the signing key.
 * @throws Error if key material is invalid, too weak, duplicated or mismatched.
 */
export async function loadJoseJwtTokenService({
  privateKey,
  publicKey,
  previousPublicKeys,
  ...policy
}: JoseJwtConfig): Promise<IJwtTokenService> {
  try {
    const signingKey = ensureStrongRsaKey(await importPKCS8(privateKey, algorithm));
    const activeKey = ensureStrongRsaKey(await importSPKI(publicKey, algorithm));
    const verificationKeys = new Map([[policy.activeKeyId, activeKey]]);
    for (const [id, pem] of Object.entries(previousPublicKeys)) {
      if (verificationKeys.has(id)) throw new Error("A verification key ID is already configured.");
      verificationKeys.set(id, ensureStrongRsaKey(await importSPKI(pem, algorithm)));
    }

    const service = new JoseJwtTokenService(policy, signingKey, verificationKeys);
    // Fail initialization if the configured public key cannot verify the signing key.
    const probe = await service.signAccessToken({
      sub: "configuration-check",
      sid: "configuration-check",
    });
    await service.verifyAccessToken(probe);
    return service;
  } catch {
    throw new Error("Invalid JWT RSA key configuration.");
  }
}
