# Authentication and JWT

The account directory resolves user and role `accountTypeId` values through the protected `IAccountTypeRepository` reference set. `AccountClassificationService` validates the exact enum code set, uses active references and roles, and rejects incompatible assignments, customer Super Admin flags and customer associations on staff accounts. UC-006 credential sessions share the current account directory with UC-007. The server uses verified identity and evaluates current grants separately on each protected operation. [Dynamic authorization](AUTHORIZATION.md)

UC-005 shares the credential and directory transaction and reuses the same cryptography, OTP limits, and local mailbox. Public registration, invited activation, sign-in, and recovery use isolated challenge purposes. Lifecycle deactivation revokes all credential sessions in the same committed change. Protected reads recheck the committed session after classifying the current account. [Account provisioning](ACCOUNT-PROVISIONING.md)

UC-006 implements `ILoginService` credential workflows for explicitly enabled local use. The DTOs normalize international and Iranian national mobile numbers, preserve password text and handle localized OTP digits as strings. Staff and customer guards resolve the current credential session through the same `IAuthenticationService` boundary.

## Local credential fixtures and sessions

`IAuthenticationService.getCurrentIdentity` verifies the RS256 access token and server-side session, then revalidates classification, roles and activity on each request. The same-origin sign-in POST replaces the current browser binding after password or OTP verification. Independent browser profiles retain separate sessions. Visiting another application area redirects an authenticated browser to its own dashboard.

Set both `DEV_AUTH_ENABLED=true` and `DEV_CREDENTIAL_AUTH_ENABLED=true` and start the loopback-only launcher. The provider is disabled in production. `data/mock/users.json` holds 17 validated synthetic identities with stable IDs and foreign keys. The generator writes a matching local Argon2id hash file and separate readable inventory under ignored `data/local/`. The runtime loads the validated hash file during composition and binds it to the same classified account IDs. Pending accounts start with an invitation and no password hash. Inactive accounts have hashes but fail account eligibility. [Manual authentication guide](../MANUAL-AUTHENTICATION-TESTING.md)

## Access token implementation

The server-only adapter uses JOSE with RS256. The active RSA private key signs and the configured public keys verify. Tokens carry only the service’s access claims `sub`, `sid`, `iss`, `aud`, `iat`, `exp` and `jti`. The protected header carries a dedicated token type and `kid`. Signatures provide integrity and authenticity. Keep confidential values in server-side storage.

Verification enforces the signature, RS256, token type, issuer, one expected audience, required claim types, issue time, expiry and configured maximum lifetime. A configured local key is required for the incoming `kid`. Embedded keys and token-supplied key references are rejected. After cryptographic verification, future protected operations still depend on active session and account records and current permissions. Current roles, ownership, seller allocations and sensitive-field policies are evaluated on the server. Super Admin bypasses RBAC only.

## Settings and rotation

| Setting                      | Purpose                                                  |
| ---------------------------- | -------------------------------------------------------- |
| `JWT_ISSUER`, `JWT_AUDIENCE` | Deployment-specific token scope                          |
| `JWT_ACCESS_TOKEN_TTL`       | UC-006 uses 900 seconds                                  |
| `JWT_ACTIVE_KEY_ID`          | Identifier for the active signing key                    |
| `JWT_PRIVATE_KEY`            | PKCS#8 PEM for the active signing key                    |
| `JWT_PUBLIC_KEY`             | SPKI PEM paired with the active signing key              |
| `JWT_PREVIOUS_PUBLIC_KEYS`   | JSON object mapping previous key IDs to SPKI public PEMs |

The factory validates settings, RSA modulus size and the active key pair. Supply secrets through server-side environment injection or a secret provider. Separate development, staging, production and test keys. Keep old public keys through the token overlap window. Tests and the explicitly enabled local runtime can generate ephemeral keys when trusted key settings are absent.

## Refresh tokens and sessions

The credential runtime stores SHA-256 indexes of opaque 256-bit refresh tokens. Each rotation atomically consumes the previous hash and adds one successor with the original 24-hour deadline. A replay revokes that session, including a concurrent winner's successor. Protected requests require a matching valid RS256 claim, current server-side session and current account. The login page can request a rotation after a protected page redirects a browser with an expired access credential. A successful identity change opens a fresh document, clearing prior client data caches.

The versioned POST handlers require the exact trusted same origin and bounded JSON bodies. Responses exclude credential data and disable caching. Cookies are HttpOnly, host-only and SameSite Strict. The writer applies Secure on HTTPS and in production. Loopback HTTP supports local testing. Logout revokes the server binding before expiring cookies. Reset consumes the recovery grant and atomically changes the hash, revokes credential sessions and invalidates pending challenges and grants.

## Password, OTP and rate policy

Password recovery sets a minimum of 12 characters with a 256-character input cap. Argon2id uses a fresh salt, 19 MiB, two passes and one lane. Unknown or uninitialized accounts run a dummy verification. Five failed attempts trigger a fixed 15-minute lock with a deadline that denied attempts leave intact. [Argon2id guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

The HMAC verifier binds a six-digit code to the mobile, purpose and opaque challenge ID. An HttpOnly cookie binds the browser to its challenge. A challenge expires after five minutes, permits five attempts and can be superseded after 60 seconds. A recovery grant expires at the original challenge deadline. The 15-minute source budgets permit 60 password attempts, 30 OTP requests and 120 OTP verifications. The mobile issuance budget permits five OTPs in that window. The loopback listener uses a shared source budget independent of caller-supplied network headers.

The synthetic mailbox uses ignored `data/runtime/auth-otp/<mailbox>/`. It writes a local operator file containing the code, purpose and expiry under the challenge ID. Normal running processes remove messages at expiry. A forced stop can leave expired files for local cleanup. Credentials, sessions, rate counters and redacted audit are held in one process. A restart discards runtime changes and reloads the generated fixture hashes. Production persistence, trusted source identification, key provisioning, SMS delivery and retention require separate design review and verification.

See the [comment-only migration draft](../migrations/drafts/0009_authentication_session_lifecycle_draft.sql) and [UC-006 verification record](../use-cases/UC-006-authentication.md).

The adapter uses the maintained [JOSE verification API](https://github.com/panva/jose/blob/main/docs/jwt/verify/functions/jwtVerify.md).
