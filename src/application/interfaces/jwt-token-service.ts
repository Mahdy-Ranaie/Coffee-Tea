export type AccessTokenClaims = { sub: string; sid: string };

export type VerifiedAccessTokenClaims = AccessTokenClaims & {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
};

export interface IJwtTokenService {
  signAccessToken(claims: AccessTokenClaims): Promise<string>;
  verifyAccessToken(token: string): Promise<VerifiedAccessTokenClaims>;
}
