# UC-005 Customer registration and staff account provisioning

## A. Executive summary

Isolated SQL Server mode routes public registration, invited activation and account administration through guarded transactions. The live isolated suite verified staff provisioning, public activation and public registration with rollback. UC-005 remains partial for production pending the approved SMS provider and deployment verification. [DB-R06 status](../database/DATABASE-CLOSURE-001.md)

All 48 approved development tasks are complete. The inventory records 5 of 33 business use cases implemented (15.2%). The technical index records 10 implemented and 5 partial entries, with 15 clean-code entries verified.

Development started from `develop` at `2ce317a`. UC-006 and UC-007 had passed their pull request checks and were merged. [UC-006 PR](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/6) · [UC-007 PR](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/7)

## B. Approved task execution

| Task   | Status    | Evidence or remaining work                                                                                                          |
| ------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| ACC-01 | COMPLETED | Reviewed the identity providers, account classifier, RBAC registry and delegation, order/customer contracts, scoped tags and tests. |
| ACC-02 | COMPLETED | Verified UC-006 and UC-007 merges, passing CI, and the current revocation and Super Admin tests before branching from develop.      |
| ACC-03 | COMPLETED | Validated 10-minute grants and 24-hour invitations independently of session policy.                                                 |
| ACC-04 | COMPLETED | Added a single current directory status with derived activity and verified-mobile metadata.                                         |
| ACC-05 | COMPLETED | Defined scoped typed account, customer, invitation, proof and directory read ports.                                                 |
| ACC-06 | COMPLETED | Separated public verification, onboarding, administrative mutations and authorized reads.                                           |
| ACC-07 | COMPLETED | Added strict action-specific payloads, shared password confirmation, redacted errors and bounded queries.                           |
| ACC-08 | COMPLETED | Reused UC-006 normalization for localized and E.164 input.                                                                          |
| ACC-09 | COMPLETED | Protected normalized mobile uniqueness across classes and lifecycle states in the write boundary.                                   |
| ACC-10 | COMPLETED | Extended shared OTP issuance and verification with a separate registration purpose.                                                 |
| ACC-11 | COMPLETED | Issued hash-indexed, single-use registration grants bound to the verified mobile and browser challenge.                             |
| ACC-12 | COMPLETED | Verified registration creates and activates a compatible customer with a first password.                                            |
| ACC-13 | COMPLETED | Assigns the protected Customer role and blocks its deactivation through role settings.                                              |
| ACC-14 | COMPLETED | Creates the minimum new retail record or reserves one explicitly reviewed existing match.                                           |
| ACC-15 | COMPLETED | Publishes account, customer, assignment, password, proof consumption and audit atomically.                                          |
| ACC-16 | COMPLETED | Reuses generic delivery responses, source and mobile budgets, resend, expiry and attempt limits.                                    |
| ACC-17 | COMPLETED | Registers executable account reads and writes through the current action registry.                                                  |
| ACC-18 | COMPLETED | Requires separate staff provisioning authority and compatible explicit role selection.                                              |
| ACC-19 | COMPLETED | Requires customer provisioning authority and verifies the intended recipient before activation.                                     |
| ACC-20 | COMPLETED | Reuses current role compatibility and delegated ceiling throughout staff provisioning and activation.                               |
| ACC-21 | COMPLETED | Pending accounts stay outside ordinary sign-in and use a fixed invitation deadline.                                                 |
| ACC-22 | COMPLETED | Activation challenge and grant bind the intended account and invitation revision.                                                   |
| ACC-23 | COMPLETED | Uses Argon2id and the inherited password bounds for the recipient's confirmed password.                                             |
| ACC-24 | COMPLETED | Checks current issuer, grant, roles, deadline and customer reservation before atomic activation.                                    |
| ACC-25 | COMPLETED | Supports rate-limited retries, expired-only renewal, invitation revocation and single-use proof.                                    |
| ACC-26 | COMPLETED | Account queries filter current roles, lifecycle and classification with bounded stable server pages.                                |
| ACC-27 | COMPLETED | Account updates accept display name only and audit the operation.                                                                   |
| ACC-28 | COMPLETED | Deactivation invalidates credential sessions and outstanding workflow proof.                                                        |
| ACC-29 | COMPLETED | Reactivation rechecks roles and prior verification and requires new sign-in.                                                        |
| ACC-30 | COMPLETED | Shares UC-007 flag ownership, protected invariant and serialized write boundary.                                                    |
| ACC-31 | COMPLETED | Records verified public onboarding and administrative lifecycle, scoped assignments and decisions.                                  |
| ACC-32 | COMPLETED | Verifies concurrent uniqueness and one-time proof, and rolls back partial drafts.                                                   |
| ACC-33 | COMPLETED | Shares one account, credential, relationship and customer publication boundary.                                                     |
| ACC-34 | COMPLETED | Added localized customer registration at its independent public route.                                                              |
| ACC-35 | COMPLETED | Added the intended recipient's activation and first-password form.                                                                  |
| ACC-36 | COMPLETED | Added the independently authorized account directory with ServerDataGrid.                                                           |
| ACC-37 | COMPLETED | Staff provisioning offers only compatible delegable role choices.                                                                   |
| ACC-38 | COMPLETED | Customer provisioning uses the fixed role and optional reviewed record association.                                                 |
| ACC-39 | COMPLETED | Account detail supports current status, confirmed lifecycle changes and expired invitation renewal.                                 |
| ACC-40 | COMPLETED | Added authorized navigation and Persian, Arabic and English labels in the existing layouts.                                         |
| ACC-41 | COMPLETED | Unit tests cover approved deadline, input, role and grid contracts.                                                                 |
| ACC-42 | COMPLETED | Integration tests exercise actual Argon2id, ephemeral RSA, onboarding, role checks, lifecycle and committed state.                  |
| ACC-43 | COMPLETED | Tests cover proof replay, purpose isolation, global duplicates, existing ownership and protected account state.                     |
| ACC-44 | COMPLETED | All 23 browser tests passed, including localized signup, staff activation and lifecycle, production denial and prior regressions.   |
| ACC-45 | COMPLETED | Applicable consolidated source, scope, architecture, formatting, type, build, browser and documentation checks passed.              |
| ACC-46 | COMPLETED | Draft 0011 describes normalized unique keys, lifecycle, proofs, role and account ownership, audit and shared transactions.          |
| ACC-47 | COMPLETED | Updated the canonical prompt, use-case and technical tracking, architecture, fake-data inventory and delivery notes.                |
| ACC-48 | COMPLETED | Generated and validated the updated status report and prepared the reviewed local branch for owner approval.                        |

## C. Affected implementation

The primary sign-in panel contains authentication controls. Unauthenticated users can open `/auth/register` and `/auth/activate` independently. Staff navigation exposes **Manage accounts** when the current identity has `account.list`. The directory and each mutation enforce their own server-side requirements.

- New code under `src/features/provisioning/`, `src/server/provisioning/`, and the registered public and staff account routes delivers the flows. Application ports, services, validation and code paths are indexed under `account-provisioning`. [Technical index](../../PROJECT-INDEX.json)
- Revised shared authentication challenge binding, committed session reads, RBAC directory projection, protected default role and lifecycle invariant, with existing fixture identities and UC-006 token settings preserved.
- Extended the scoped memory adapter and order customer reader to publish or read the minimum customer relationship consistently. Reused the catalog customer DTO, protected account references, Argon2id, isolated local delivery, shared UI grids and dialogs.
- The reviewed scope contains zero open tracked refactor identifiers. UC-015 remains the planned broader customer profile and management workflow.

## D. Security verification

| Boundary                   | Evidence                                                                                                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Approved onboarding policy | Verified local customer signup, invited staff and customer activation, fixed Customer role and explicit staff roles. Normal sign-in follows success.                                                  |
| Uniqueness and proof       | Global normalized uniqueness includes pending and inactive records. Integration coverage exercises concurrent creation, isolated purposes, browser and mobile binding, single consumption and expiry. |
| Approved timers            | Registration and activation grants last 10 minutes. The invitation lasts 24 hours. Shared OTP limits remain at five minutes, 60 seconds between sends and five attempts.                              |
| Delegation and lifecycle   | Current issuer and role scope are rechecked at activation. Deactivation clears applicable proof and revokes all sessions. Reactivation checks prior verification and current relationships.           |
| Super Admin                | Flag updates stay in UC-007. Flagged accounts require protected demotion before deactivation and the shared invariant preserves a final active Super Admin.                                           |
| Customer ownership         | New profiles receive a minimum business record. Existing history requires an authorized reviewed match and verified recipient activation.                                                             |
| Credentials and audit      | Password hashes, current account, role, customer relationship, proof and audit commit atomically. Read projections and audit exclude session and OTP material.                                        |
| Delivery                   | Both local flags and loopback gate apply to registration, activation and account administration.                                                                                                      |

## E. Quality gates

| Check                                                                               | Result                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --prefer-offline --no-audit --no-fund`                                      | Passed with 466 packages in an isolated Windows checkout.                                                                                                                                                                             |
| `npm test`                                                                          | 143 unit and integration tests passed, including 13 new contract and workflow cases.                                                                                                                                                  |
| `npm run build`                                                                     | Passed in the isolated checkout.                                                                                                                                                                                                      |
| `npm run test:e2e -- --workers=1 --timeout=120000 --max-failures=1`                 | 23 passed on installed Chrome. Early registration tests selected the login input before navigation completed. The test now waits for the target route. Test-owned listeners were stopped after assertions to finish Windows teardown. |
| `npm run format:check`, ESLint, `npm run typecheck`, dependency direction, Git diff | Passed. Invitation expiry projection moved into the server query to keep rendering pure.                                                                                                                                              |
| `npm run docs:code:check`                                                           | Passed source and index checks, TypeDoc and four tooling tests. Corrected private types referenced from public documentation signatures.                                                                                              |
| `npm run docs:status` and `npm run docs:check`                                      | Passed report freshness and DOCX synchronization after regenerating Prompt01.                                                                                                                                                         |
| UC-005 GitHub CI, SQL Server and production SMS                                     | Await authorized GitHub delivery, approved database execution and provider integration. Local browser tests verify synthetic provisioning denial in production.                                                                       |

## F. Documentation and tracking

Prompt01 v0.0.4 records the approved UC-005 configuration. The implementation updates both indexes, architecture, README, changelog and fake-data tracking. The new migration draft is descriptive. [Architecture](../architecture/ACCOUNT-PROVISIONING.md) · [Draft 0011](../migrations/drafts/0011_account_provisioning_draft.sql) · [Status evidence](../PROJECT-STATUS-EVIDENCE.json)

## G. Decisions, risks and blockers

- Public registration creates new customer records. Staff-assisted review is required for a matching legacy customer record. Multiple matches or an existing ownership claim block association.
- Expired pending invitations can be renewed. Withdrawing a pending invitation preserves the identity and blocks reactivation of the never-verified record.
- Credential sessions require the committed account status. Historical account and customer IDs referenced by persisted orders stay reserved across development restarts. FIXAUTH adds pending synthetic accounts that use the normal activation flow.
- The isolated guarded transactions persist account, credential, invitation and audit changes. Primary cutover, production SMS and retention require their separate approvals.

## H. Proposed GitHub delivery

The local branch `feature/uc-005-account-provisioning` is based on `develop` at `2ce317a`. The proposed commit is `feat: implement customer registration and staff account provisioning`. The proposed pull request targets `develop`. Commit, push, opening the pull request and the later merge require explicit owner approval.

The reviewed working tree contains 41 modified tracked files and 35 new scoped files. Six pre-existing catalog images are outside the delivery scope.
