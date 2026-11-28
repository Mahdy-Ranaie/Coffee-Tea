# Authentication and JWT

Milestone 01 defines `ILoginService` for mobile/password and mobile/OTP workflows, and `IJwtTokenService` for signing and verifying access tokens. The login DTOs and Zod schemas validate the shape of normalized international mobile numbers, preserve password input and handle OTPs as strings so leading zeroes are preserved. Account lookup, credential verification, OTP delivery and the session lifecycle belong to Milestone 03. The sign-in page remains a shell.

## Temporary local staff access

`IAuthenticationService.getCurrentIdentity` provides the current server-side identity. The composition root supplies the synthetic Development Super Admin with Admin and Seller roles only when `NODE_ENV=development` and the server-side flag `DEV_AUTH_ENABLED` is exactly `true`. Elsewhere the current provider resolves no identity and the protected staff pages redirect to the sign-in shell. The local account requires no credentials, cookies, JWT configuration or persistence.

Set the flag in `.env.local` and run `npm run dev` on loopback. The staff layout marks development mode, and the sign-in route redirects to the dashboard when the shared guard resolves the temporary identity. Protected Server Components use `requireStaffPageIdentity`. Staff REST handlers and Server Actions use `getStaffIdentity` at their entry points and must reject an absent identity before accessing data. Keep business validation, inventory constraints, confirmations and order-status transitions in the existing workflow boundaries.

Development identities are loaded server-side from `data/mock/users.json`. The default `DEV_AUTH_PROFILE=admin` resolves the existing Development Super Admin. Set `seller` or `seller2` for distinct seller-only actors when testing order ownership. Choose profiles through local server configuration.

## Access token implementation

The server-only adapter uses JOSE with RS256. The active RSA private key signs and the configured public keys verify. Tokens carry only the service’s access claims `sub`, `sid`, `iss`, `aud`, `iat`, `exp` and `jti`. The protected header carries a dedicated token type and `kid`. Signatures provide integrity and authenticity. Keep confidential values in server-side storage.

Verification enforces the signature, RS256, token type, issuer, one expected audience, required claim types, issue time, expiry and configured maximum lifetime. A configured local key is required for the incoming `kid`. Embedded keys and token-supplied key references are rejected. After cryptographic verification, future protected operations still depend on active session and account records and current permissions. Current roles, ownership, seller allocations and sensitive-field policies are evaluated on the server. Super Admin bypasses RBAC only.

## Settings and rotation

| Setting                      | Purpose                                                  |
| ---------------------------- | -------------------------------------------------------- |
| `JWT_ISSUER`, `JWT_AUDIENCE` | Deployment-specific token scope                          |
| `JWT_ACCESS_TOKEN_TTL`       | Seconds, default 300 and maximum 900                     |
| `JWT_ACTIVE_KEY_ID`          | Identifier for the active signing key                    |
| `JWT_PRIVATE_KEY`            | PKCS#8 PEM for the active signing key                    |
| `JWT_PUBLIC_KEY`             | SPKI PEM paired with the active signing key              |
| `JWT_PREVIOUS_PUBLIC_KEYS`   | JSON object mapping previous key IDs to SPKI public PEMs |

The factory explicitly validates settings, RSA modulus size and the active key pair when invoked. Supply secrets through server-side environment injection or a secure secret provider. Separate development, staging, production and test keys. Keep old public keys through the overlap window and remove them after the corresponding tokens expire. Tests generate ephemeral keys in memory. Public routes and the demo run with the example JWT settings unset.

## Refresh tokens and sessions

Milestone 03 will use high-entropy opaque refresh tokens. Persist only a hash and session metadata once database integration is approved. Rotate on refresh, revoke on replay, logout or account deactivation, and enforce expiration. Plan cookie delivery with Secure, HttpOnly and appropriate SameSite attributes plus CSRF protection. Session persistence, key-provider selection, SMS delivery policy and RBAC remain pending.

The adapter uses the maintained [JOSE verification API](https://github.com/panva/jose/blob/main/docs/jwt/verify/functions/jwtVerify.md).
