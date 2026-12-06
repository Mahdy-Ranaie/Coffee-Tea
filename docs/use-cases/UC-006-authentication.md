# UC-006 Authentication and session lifecycle

### Account lifecycle extension

ACC-EXT-D03 and ACC-EXT-D07 retain required mobile as the authentication identifier and require genuine mobile verification for mobile OTP sign-in and recovery. Assisted staff may use password sign-in only while otherwise eligible. Preserve public OTP onboarding, session revocation and purpose-specific verification. The UC-005 specification records the proposed GWP-012?015 changes, pending assisted-reactivation decision and manual acceptance. Existing UC-006 evidence retains its original scope. [UC-005 account lifecycle specification](UC-005-account-provisioning.md#account-lifecycle-and-validation-implementation-specification)

UC-006 remains `PARTIAL` for production. The credential workflows use guarded SQL Server persistence in enabled isolated development. Prior live checks verified password and OTP sign-in, recovery, refresh rotation and refresh-only logout. F02 is applied and history reconciliation is pending. Production requires its approved cutover, an SMS provider, secure key provisioning and production verification. [DB-R06 status](../database/DATABASE-CLOSURE-001.md)

The development implementation merged into `develop` in [PR #6](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/6). UC-007 uses the verified session and shares the current classified account directory. [Dynamic authorization](UC-007-dynamic-rbac.md)

The subsequent FIXAUTH amendment removes the original selector and initializes 17 credential-based synthetic accounts. The tasks below record the PR #6 implementation history. See the [manual workflow](../MANUAL-AUTHENTICATION-TESTING.md) and [current QA-001 evidence](../TEST-STATUS.md).

UC-005 binds the existing credential operations to the shared directory and adds isolated onboarding challenge purposes. [Provisioning and session integration](../architecture/ACCOUNT-PROVISIONING.md)

The indexed business counts and separate technical verification counts appear in the [project status report](../PROJECT-STATUS.md). The approved configuration is in [Prompt01 section 3](../master-prompts/Prompt01-Project-initialization.md#3-identity-and-authorization).

## Approved work

| Task    | Status    | Evidence or remaining work                                                                                                |
| ------- | --------- | ------------------------------------------------------------------------------------------------------------------------- |
| AUTH-01 | COMPLETED | Reviewed login/JWT ports, the shared resolver, classifier, account fixture adapter, guards, the selector and their tests. |
| AUTH-02 | COMPLETED | Centralized and validated lifetimes, access and OTP limits, throttling and local gates.                                   |
| AUTH-03 | COMPLETED | Added classified account lookup and transaction-bound credential operations.                                              |
| AUTH-04 | COMPLETED | Added atomic session, refresh, revocation and audit transaction operations.                                               |
| AUTH-05 | COMPLETED | Extended the credential context and validation. Kept raw token material inside the server.                                |
| AUTH-06 | COMPLETED | Injected Argon2id hashing with unique salts and a dummy verification hash.                                                |
| AUTH-07 | COMPLETED | Implemented eligible-account password login with normalized mobiles and generic failures.                                 |
| AUTH-08 | COMPLETED | Enforced account identifier and shared loopback source budgets with fixed deadlines.                                      |
| AUTH-09 | COMPLETED | Recorded redacted password, OTP, recovery, refresh, replay, revocation and logout events.                                 |
| AUTH-10 | COMPLETED | Bound codes to mobile, purpose and challenge with HMAC, expiry, supersession and atomic consumption.                      |
| AUTH-11 | COMPLETED | Added an injectable delivery port and a private loopback-only synthetic mailbox.                                          |
| AUTH-12 | COMPLETED | Added request, resend and code exchange for an independent session.                                                       |
| AUTH-13 | COMPLETED | Added single-use recovery grants and atomic password replacement and session revocation.                                  |
| AUTH-14 | COMPLETED | Reused RS256 issuance and verification with the approved lifetime on UC-006.                                              |
| AUTH-15 | COMPLETED | Generated opaque 256-bit refresh credentials and indexed their hashes.                                                    |
| AUTH-16 | COMPLETED | Serialized refresh rotation. Consumed-token replay revokes the affected session.                                          |
| AUTH-17 | COMPLETED | Required verified JWT claims, an active server session and current classified account.                                    |
| AUTH-18 | COMPLETED | Enforced absolute expiry and both browser-scoped and account-wide revocation.                                             |
| AUTH-19 | COMPLETED | Revoked the server binding before clearing cookies and returning logout success.                                          |
| AUTH-20 | COMPLETED | Centralized host-only HttpOnly cookies and checked trusted origin for mutations.                                          |
| AUTH-21 | COMPLETED | Added the password form alongside the existing selector.                                                                  |
| AUTH-22 | COMPLETED | Added mobile, code, resend and feedback states for OTP sign-in.                                                           |
| AUTH-23 | COMPLETED | Added recovery request, code verification and confirmed password replacement.                                             |
| AUTH-24 | COMPLETED | Routed both local providers through existing server composition and shared protected-area guards.                         |
| AUTH-25 | COMPLETED | Localized the forms and session controls for Persian, Arabic and English.                                                 |
| AUTH-26 | COMPLETED | Drafted credential, session, challenge, counter and audit storage and concurrency design.                                 |
| AUTH-27 | COMPLETED | 119 Vitest tests passed, including 12 new integration tests for credential, challenge and session behavior.               |
| AUTH-28 | COMPLETED | 19 Playwright tests passed, including three new browser and boundary regressions.                                         |
| AUTH-29 | COMPLETED | Scoped policy review, ESLint, formatting, type checks, architecture checks, build and tests passed.                       |
| AUTH-30 | COMPLETED | Updated Prompt01, synchronized its Word copy and updated architecture, fake-data and both indexes.                        |
| AUTH-31 | COMPLETED | Generated the project report, validated delivery evidence and prepared the proposed commit and approval request.          |

## Security controls and evidence

| Boundary              | Scoped implementation                                                                                                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Passwords             | Argon2id, unique salts, full input verification, 12-character minimum on reset and 256-character input caps. Generic failures cover unknown, inactive and ineligible accounts.                                   |
| Access                | The existing RS256 adapter checks trusted key IDs, algorithm, issuer, audience, expiry and typed claims. Server-side account status, scope and current session govern access. Lifetime is 15 minutes.            |
| Refresh               | Opaque refresh credentials use SHA-256 indexes. Atomic rotation retains the 24-hour absolute deadline. Replay revokes the affected family, and independent sessions retain their own state.                      |
| OTP                   | Six digits, five minutes, 60-second resend interval, five verification attempts. HMAC verifies the mobile, purpose and current browser challenge. Consumption and session or grant creation share a transaction. |
| Abuse and audit       | Five failed password attempts trigger a fixed 15-minute throttle. Shared loopback and mobile budgets constrain request and verification volume. Events contain redacted metadata.                                |
| Recovery and logout   | Recovery consumes its grant, replaces the hash and revokes account sessions. Logout targets the current browser, then clears its cookies.                                                                        |
| Cookies and CSRF      | Host-only HttpOnly SameSite Strict cookies, Secure on HTTPS and production, exact Origin and bounded JSON parsing for posted input.                                                                              |
| Development isolation | Both local flags and the loopback gate apply to credential authentication. The local operator mailbox has no application endpoint. Production endpoints fail closed.                                             |

## Quality gates

| Command or review                                                   | Actual result                                                                                                                                                                |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| npm ci --prefer-offline in a temporary checkout                     | Passed, 466 packages, and Argon2id loaded. The initial launch from the Windows ampersand path hit npm's shell handling.                                                      |
| npm run format:check and npm run lint                               | Passed.                                                                                                                                                                      |
| npm run typecheck and domain/application dependency-direction check | Passed.                                                                                                                                                                      |
| npm test                                                            | 119 passed, including 12 credential lifecycle integration tests.                                                                                                             |
| npm run build                                                       | Passed. The production browser checks confirm local authentication is denied.                                                                                                |
| npm run test:e2e -- --workers=1 --timeout=120000                    | 19 passed on installed Chrome. Corrected an initial browser expiry comparison to examine the exact server header. Stopped the local test servers to finish Windows teardown. |
| npm run docs:code:check                                             | Passed both indexes, source metadata, TypeDoc and four tooling tests.                                                                                                        |
| npm run docs:status and npm run docs:check                          | Passed report freshness and Prompt01 Word synchronization.                                                                                                                   |
| git diff --check and inventory comparison                           | Passed. The existing baseline, unrelated technical and business entries, and stable IDs were preserved.                                                                      |

The SQL Server and provider checks require owner-approved production integration. All browser delivery and service tests used synthetic data.

## Decisions and remaining work

- Use the classified JSON account directory and process-local transactional memory. A restart discards passwords, sessions, limits and audit. The synthetic mailbox is limited to local operator access.
- Treat simultaneous refreshes with the same consumed credential as replay. This can require reauthentication in two tabs that refresh at the same time.
- Use a fixed shared loopback rate budget. Production requires trusted source derivation and distributed or durable rate enforcement.
- Review production key configuration, SMS reliability, deployment and retention as part of the approved production design. UC-005 provisioning and UC-007 dynamic RBAC remain tracked independently.

## Affected implementation

- New application files under `src/application/services/authentication-*.ts` and the authentication security and session repository ports define the scoped workflows. The new infrastructure adapters implement Argon2id, the synthetic mailbox and transactional memory.
- New presentation files under `src/features/authentication/` implement localized forms and session controls. The new versioned auth handler, cookie adapter, policy and composition bind those workflows to the application.
- Refactored the existing authentication composition and local selector binding to share identity resolution and revoke replaced credentials. Updated the sign-in page, protected layouts, login DTOs and schemas, legacy endpoint, JWT config, example settings and dependency lock.
- Reused `ILoginService`, `IAuthenticationService`, `IJwtTokenService`, the JOSE adapter, account classification, authorization guards and ConfirmDialog. Reviewed the synthetic account directory, locale handling and staff/customer authorization paths.
- Added the integration and browser authentication suites. Updated the existing contract regression and Playwright development fixture configuration. Unrelated technical records and the initial clean-code baseline were compared with the inspected base.
- No scoped refactor IDs were open. The remaining technical work is tracked under UC-006 and the SQL Server draft.

## Delivery

The local review branch is `feature/uc-006-authentication`, based on `develop` commit `c49aa01`. The proposed Conventional Commit is `feat: implement local authentication and session lifecycle`. Review the scoped changes and seek approval for the commit, push and pull request against `develop`. Merge and production integration have separate approval gates.

[Architecture and settings](../architecture/AUTHENTICATION-AND-JWT.md) · [SQL Server design draft](../migrations/drafts/0009_authentication_session_lifecycle_draft.sql) · [Fake-data inventory](../FAKE-DATA-TRACKING.md)
