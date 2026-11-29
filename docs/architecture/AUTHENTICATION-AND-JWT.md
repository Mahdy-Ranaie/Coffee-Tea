# Authentication and JWT

The account directory resolves user and role `accountTypeId` values through the protected `IAccountTypeRepository` reference set. `AccountClassificationService` validates the exact enum code set, uses active references and roles, and rejects incompatible assignments, customer Super Admin flags and customer associations on staff accounts. Guards and order authorization consume the classified account code.

Milestone 01 defines `ILoginService` for mobile/password and mobile/OTP workflows, and `IJwtTokenService` for signing and verifying access tokens. The login DTOs and Zod schemas validate the shape of normalized international mobile numbers, preserve password input and handle OTPs as strings so leading zeroes are preserved. Account lookup, credential verification, OTP delivery and the session lifecycle belong to Milestone 03. The sign-in page remains a shell.

## Temporary local browser sessions

`IAuthenticationService.getCurrentIdentity` resolves the browser's opaque credential to a server-side account binding and revalidates classification, roles and activity on every request. The registry stores token hashes and expires sessions after eight hours or on process restart. The host-only cookie is HttpOnly and SameSite Strict. HTTPS adds Secure. The development launcher supports loopback HTTP. The same-origin POST replaces the browser's previous credential only after validating the selected account.

The selector is available when `NODE_ENV=development`, `DEV_AUTH_ENABLED=true` and the request uses a loopback host. `npm run dev` binds to loopback. The selector posts to `/api/dev/session` and navigates to the selected account type's dashboard. Visiting another area redirects an authenticated browser to its own dashboard. Both layouts include **Switch user**. The endpoint returns 404 outside the permitted environment.

The six selectable accounts are defined in `data/mock/users.json` and `data/mock/roles.json`. Two customer accounts link to existing customer IDs 1 and 2. The dashboard projects only the verified customer's profile and the ten most recent orders that reached confirmation, including final invoice numbers. Staff order endpoints retain role and seller ownership checks. The accountant can access the staff dashboard with an Accountant role and has no order workflow grants.

The owner approved these development rules for consolidation in Prompt01 section 3, Prompt03 sections 2–4 and 6, Prompt04 section 4, and Prompt05 sections 2 and 8 at the next pre-commit review. Synchronize the existing authentication and customer experience index entries at that time.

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
