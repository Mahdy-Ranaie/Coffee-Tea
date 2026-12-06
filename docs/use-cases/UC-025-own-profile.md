# UC-025 — My Profile

PROFILE-001 implements ADR-07-01 at `/account/profile`. Both protected areas link to the same read-only page. The staff projection contains account name, verified account mobile and localized classification. Eligible linked customers see those same account fields plus the name and code of their active customer record. An unverified mobile number is withheld.

The server resolves the current session and existing area authorization before selecting the account. The restricted Prisma runtime read rechecks the active classification and the current customer association in SQL Server. The route takes no subject identifiers and has no profile write surface or temporary persistence fallback. Labels use the existing English, Persian and Arabic dictionaries and document direction.

## Verification and owner UAT

The focused unit tests exercise session and permission denial, current ownership, DTO field isolation and fail-closed behavior. A read-only primary Prisma run verified the exact staff and two customer projections and rejected mismatched associations, inactive staff and pending customers. Clean Chromium confirmed the anonymous and invalid-token redirects, ignored injected subject parameters and verified English, Persian and Arabic document direction on sign-in. Signed-in profile rendering and owner acceptance remain pending under ADR-07-02 and QA2-40.

### Manual acceptance checklist

Run in the approved application environment. Under DB-SIMPLIFY-001 the four checks can proceed independently using the existing classification labels. Verify the optional bilingual classification titles at the MULTILINGUAL-001 deployment gate. All items are mandatory. Owner confirmation is pending.

On December 6, 2026, the existing loopback application at `http://127.0.0.1:3000` returned HTTP 200 on `/auth/login` and redirected an anonymous request for `/account/profile` to sign-in. These readiness checks used no signed-in test identity. Signed-in owner observations are pending for the four checks below.

| #   | Acceptance ID  | Owner action and observable expected result                                                                                                                          | Status  |
| --- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1   | PROFILE-UAT-01 | In separate signed-in browser profiles, use **My Profile** from one staff and two customer accounts. All three links open `/account/profile`.                        | NOT RUN |
| 2   | PROFILE-UAT-02 | Verify each identity sees its own name, verified mobile and classification. Staff see no customer section. Each customer sees only their own customer name and code. | NOT RUN |
| 3   | PROFILE-UAT-03 | Append `?accountId=1&customerId=2` and confirm the displayed subject stays the same. Direct access in a signed-out browser redirects to sign-in.                     | NOT RUN |
| 4   | PROFILE-UAT-04 | Switch between English, Persian and Arabic. Labels, reading direction and mobile-number display remain readable. The page offers no edit or password action.         | NOT RUN |

UAT-012 own-password changes are tracked separately.
