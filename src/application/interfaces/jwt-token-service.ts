/** Server-issued principal and session identifiers for signing an access token. */
export type AccessTokenClaims = { sub: string; sid: string };

/** Access token identifiers and verified issuer, audience, lifetime and token ID. */
export type VerifiedAccessTokenClaims = AccessTokenClaims & {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
};

/** Signs and verifies short-lived access tokens using trusted server key configuration. */
export interface IJwtTokenService {
  /** Signs the principal and session identifiers with the active key and configured expiry. */
  signAccessToken(claims: AccessTokenClaims): Promise<string>;
  /**
   * Verifies an access token and extracts its typed claims.
   * @param token - Compact serialized token received from an untrusted caller.
   * @returns Verified claims for a subsequent server-side session check.
   * @throws InvalidAccessTokenError if token validation fails.
   */
  verifyAccessToken(token: string): Promise<VerifiedAccessTokenClaims>;
}
