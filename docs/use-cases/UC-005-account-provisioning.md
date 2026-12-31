# UC-005 Customer registration and staff account provisioning

> **DB-SIMPLIFY-002:** Prior isolated and restore-rehearsal execution records and pinned artifacts are historical evidence. Active development migration preflight, execution, reconciliation and verification use ProductFlow_Dev alone with the [current recovery and approval safeguards](../master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy).

## A. Executive summary

Isolated SQL Server mode routes public registration, invited activation and account administration through guarded transactions. The live isolated suite verified staff provisioning, public activation and public registration with rollback. UC-005 remains partial for production pending the approved SMS provider and deployment verification. [DB-R06 status](../database/DATABASE-CLOSURE-001.md)

All 48 approved development tasks are complete. The inventory records 5 of 33 business use cases implemented (15.2%). The technical index records 10 implemented and 5 partial entries, with 15 clean-code entries verified.

Development started from `develop` at `2ce317a`. UC-006 and UC-007 had passed their pull request checks and were merged. [UC-006 PR](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/6) · [UC-007 PR](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/7)

### Account lifecycle and validation implementation specification

The STATUS-001–004 offline package preserves the existing lifecycle rules and API status codes while moving User and Customer status storage to separate checked integers. It requires a coordinated application and schema cutover after drafts `0016`–`0019`. Existing invitation, verified-mobile, restoration and RBAC eligibility gates still apply. [Status contract](../database/STATUS-001-004.md)

PROFILE-002 personal fields remain deferred for v0.1.0-pre.1.

The owner approved the decisions below on December 6, 2026 for design registration and scope reconciliation. The proposed implementation details are recorded separately. Database execution requires separate authorization under DB-SIMPLIFY-001.

#### Owner-approved decisions

| Decision ID  | Status   | Approved wording                                                                                                                                                                  |
| ------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ACC-EXT-D01  | APPROVED | Add nullable email without uniqueness or indexing requirements.                                                                                                                   |
| ACC-EXT-D02  | APPROVED | Preserve email local-part case and lowercase its domain as a STRING-NORM-001 exception.                                                                                           |
| ACC-EXT-D03  | APPROVED | Keep mobile required and retain it as the existing authentication identifier.                                                                                                     |
| ACC-EXT-D04  | APPROVED | Support administrator-assisted activation for staff accounts without OTP.                                                                                                         |
| ACC-EXT-D05  | APPROVED | Require secure recipient identification and private password enrollment.                                                                                                          |
| ACC-EXT-D06  | APPROVED | Grant assisted activation authority to approved Admin roles and protected Super Admin accounts.                                                                                   |
| ACC-EXT-D07  | APPROVED | Deny mobile OTP sign-in and recovery until mobile verification succeeds.                                                                                                          |
| ACC-EXT-D08  | APPROVED | Reconcile assisted-account reactivation with ACC-D01 before implementation.                                                                                                       |
| UI-VAL-D01   | APPROVED | Apply prominent red validation errors and actionable correction guidance globally.                                                                                                |
| NAV-TYPE-D01 | APPROVED | Reuse existing MenuType relationships and integrate typed rendering with NAV-001.                                                                                                 |
| ACC-D01      | APPROVED | Authorized staff can restore a never-verified inactive account to PENDING_ACTIVATION and issue a new invitation. The recipient must complete verification before becoming active. |

ACC-D01 selected **Option B — Restore pending activation**. The exact owner approval was “I approve account lifecycle decision ACC-D01: Option B — Restore pending activation. Assess the implementation impact before making changes.”

#### Requirement traceability and status

The crosswalk uses the approved decision wording and the existing assessment. It groups requirement IDs where the supplied scope does not include individually worded requirements. Earlier onboarding, RBAC and QA evidence remains recorded under its existing scope. The offline implementation and remaining acceptance are recorded below.

| Existing requirement IDs | Decision coverage    | Work remaining                                                                                                                   |
| ------------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| ACC-EXT-01–03            | ACC-EXT-D01–03       | Optional email, field rules and forms, required mobile identifier.                                                               |
| ACC-EXT-04–06            | ACC-EXT-D04–07       | Staff-only assisted activation, secure recipient handoff, private enrollment and constrained authority, plus mobile proof gates. |
| ACC-EXT-07               | ACC-EXT-D08, ACC-D01 | Restore never-activated accounts to pending. Define when previously assisted staff can return to active.                         |
| UI-VAL-01–02             | UI-VAL-D01           | Global BUG-003 feedback using shared rules, field messages, summary and focus.                                                   |
| NAV-TYPE-01–03           | NAV-TYPE-D01         | Reuse protected MenuType relationships and verify typed Role–Menu rendering with NAV-001.                                        |

#### Account fields and lifecycle

- **Email.** Proposed `dbo.users.email NVARCHAR(254) NULL`, mapped as `email String? @db.NVarChar(254)` on Prisma `User`. No default, backfill, unique constraint, index, PK or FK change. Add the field to public registration and authorized staff create, detail and edit views. Reuse shared schema validation in the service after trimming surrounding whitespace and lowercasing only the domain. Preserve local-part case. Reject malformed or overlong values. On edit, an omitted field preserves the value and explicit null or trimmed blank clears it. Return localized correction guidance. Keep the address out of public projections, token claims and audit payloads. Mobile stays required and unique under the current normalization and sign-in contract.
- **Activation evidence.** Prefer one nullable `dbo.users.activation_method NVARCHAR(8)` column, Prisma `activationMethod String? @map("activation_method") @db.NVarChar(8)`, with permitted non-NULL codes `OTP` and `ASSISTED` enforced by one CHECK. Keep NULL for legacy or unenrolled rows and evaluate it with credential and lifecycle evidence. Set the method atomically with initial activation. Preserve the method on subsequent mobile verification, deactivation and reactivation. Existing verified accounts with a credential retain their baseline reactivation path. Unclassified inactive cases without reliable evidence fail closed. No blanket inference or backfill is proposed.

| Prior lifecycle evidence                                           | Required or proposed transition                                                                                                                                                                                                                                                                                                                                         | Authentication boundary                                                                                                     |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Never activated, including deactivated while pending               | **Approved ACC-D01.** Authorized staff restore to `PENDING_ACTIVATION` and issue a new invitation atomically. Retire prior proofs. Use the existing recipient verification path to activate.                                                                                                                                                                            | Deny sign-in and sessions while pending.                                                                                    |
| OTP activated or verified legacy account with a current credential | Preserve existing `INACTIVE` → `ACTIVE` rules, including current role, target and customer-link checks. Preserve recorded mobile verification.                                                                                                                                                                                                                          | Require fresh sign-in. Existing verified-mobile flows apply.                                                                |
| Previously assisted staff                                          | **Proposed under ACC-EXT-D08.** Permit credential-preserving reactivation when durable assisted evidence and current eligibility pass under existing reactivation authority. Retain the current mobile verification value. Until that rule is settled, keep the current verified-mobile reactivation gate and deny direct reactivation of unverified assisted accounts. | An active assisted account can use mobile and password. OTP sign-in and mobile recovery require actual mobile verification. |

Protect inactive accounts by retaining session and proof revocation. Restore and reactivate never create a credential or revive sessions. A null mobile verification timestamp cannot establish that an account has never been activated. A deployed assisted activation requires independent mobile-verification gates at OTP/login and recovery issuance, challenge verification and credential replacement. Preserve public registration and invited activation, which verify mobile as part of onboarding. Any later mobile verification must require genuine proof of possession and cannot derive from the assisted authorization.

#### Proposed routes, trust and transactional writes

| HTTP contract                                                                                                                        | Trusted action and authority                                                                                                                                                                                                                              | Service responsibility                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing `POST /api/v1/staff/accounts/account.provisionStaff`, `/account.provisionCustomer`, `/account.update` under the same prefix | Existing actions and `accounts.provisionStaff`, `accounts.provisionCustomer`, `accounts.update`, respectively                                                                                                                                             | Extend existing guarded create and metadata contracts with optional email. Preserve validation, concurrency and target scope.                                              |
| Existing `POST /api/v1/provisioning/registration/complete` and `/activation/complete` under the same prefix                          | Existing purpose-specific OTP/browser proof                                                                                                                                                                                                               | Registration accepts optional email. Preserve both public OTP contracts. Persist OTP activation evidence only after proof succeeds.                                        |
| Proposed `POST /api/v1/staff/accounts/account.authorizeAssistedActivation`                                                           | `account.authorizeAssistedActivation` → `accounts.activateAssisted` plus existing staff provisioning and target-scope checks. Approved Admin roles receive the explicit permission. Protected staff Super Admin retains the existing bypass of RBAC only. | Issue a current, expiring authorization for an eligible pending staff account after confirmation. Verify delegated scope and block self-escalation.                        |
| Proposed `POST /api/v1/provisioning/assisted-activation/complete`                                                                    | Server-selected assisted enrollment purpose and verified one-use recipient proof                                                                                                                                                                          | Privately enroll the initial password. Use independent server-side proof verification and the current invitation revision. This public route receives no staff permission. |
| Proposed `POST /api/v1/staff/accounts/account.restorePendingActivation`                                                              | `account.restorePendingActivation` → existing `accounts.reactivate` plus target-class provisioning authority                                                                                                                                              | Restore an eligible never-activated account to pending and issue a new invitation within one guarded transaction.                                                          |
| Existing `POST /api/v1/staff/accounts/account.reactivate`                                                                            | `account.reactivate` → existing `accounts.reactivate`                                                                                                                                                                                                     | Reactivate a previously activated eligible account under the applicable evidence rule. Never issue an enrollment invitation from this path.                                |

Reuse the account administration, public provisioning, authorization and session services. Keep the staff issuance and recipient redemption payloads separate. The proposed recipient UI route is `/auth/activate/assisted`. Proposed proof handling reuses the current invitation revision, authorization audit and signing infrastructure. Use a distinct purpose and audience, a short expiry within the invitation lifetime, binding to account, revision and issuer, and an independently verified handoff that does not rely on unverified mobile or email. Use the existing target-indexed authorization audit to persist the successful issuance purpose and revision. Require that binding at redemption and prevent the ordinary OTP path from consuming an assisted-only revision. The staff UI never collects the password or receives a sign-in token. The recipient sets and confirms a private password. The guarded write rechecks current actor authority, recipient proof, lifecycle state, compatible roles, absent credential and current invitation under existing locking and version rules. Persist the Argon2id credential, activation method, status, invitation consumption, competing-proof retirement, audit and receipt atomically. Preserve the null mobile verification value on assisted enrollment. Issues, redemption, restoration and reactivation audit safe actor/target identifiers, outcome, method and revision as applicable. Store no password, hash, email or raw proof in audit or response receipts.

#### Minimum additive package and roadmap

| Classification    | Proposed change                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PHYSICAL SCHEMA   | Two nullable user columns, the activation-method CHECK and, only for new receipt-backed operations, the existing receipt operation-ID CHECK extension. No new table, FK, index, uniqueness rule or primary key change.                                                                                                                                                                   |
| STORED PROCEDURE  | Extend GWP-001/002/003 for email intake, GWP-005 for metadata, and GWP-003/004 to record OTP activation. Add guarded assisted issuance/redemption and guarded pending restoration. Preserve all existing GWP IDs, legacy request digests and receipts. Apply purpose-specific mobile verification to GWP-012–015. Extend GWP-008 only if the assisted reactivation proposal is selected. |
| REFERENCE DATA    | Proposed `accounts.activateAssisted`, trusted staff issue and restore actions, and exact endpoint/method mappings in existing registries. The proof-only handler stays independently authorized by purpose, without a staff grant.                                                                                                                                                       |
| RELATIONSHIP DATA | Assign only to the reviewed Admin role IDs. Preserve the protected Super Admin flag and all other grants. Grant EXECUTE individually for any new procedures under the existing restricted login and pool.                                                                                                                                                                                |
| NO CHANGE         | Preserve existing account IDs, mobile rules, user links, keys, history, applied migrations, connection strings, restricted application login and shared Prisma pool. NAV-001 reuses the existing menu type relationship.                                                                                                                                                                 |

1. Complete the recipient identity/handoff design and assisted-reactivation decision below. Pin the smallest compatible additive account package and its targeted tests.
2. Implement account and email contracts while keeping pre-migration projections explicit. Add the mobile OTP and recovery gates before exposing assisted enrollment. Verify original onboarding and existing request contracts.
3. Implement bounded authorized forms and the shared BUG-003 feedback under STRING-NORM-001 and UAT-CHECKLIST-001. Rehearse the approved account package in isolation after database authorization. Reuse QA2-12–20, QA2-28–30 and QA2-40 as evidence references without changing them.
4. Deliver typed rendering within NAV-001. Keep dashboard widgets in the existing DASHBOARD-001 dependency and retain the established business roadmap. [NAV-001 impact](../database/ROLE-MENU-MATRIX.md#nav-type-0103-impact-assessment)

**Open design choices.** Select the independently verified recipient handoff and approved proof lifetime, and decide whether previously assisted staff can reactivate without verified mobile as proposed. Confirm concrete Admin role IDs when reviewing the reference and relationship package, and identify an authorized proof-of-possession path for later mobile verification if unverified staff need OTP or recovery. These choices do not reopen the recorded approvals.

#### Offline implementation and isolated deployment package

The primary-compatible 0024 ACC draft is prepared against the recorded 0022/0023 baseline and remains execution-gated. It precedes the 0025 NAV draft. The pinned 0016 file remains the historical isolated artifact. [Primary deployment review](../migrations/drafts/0024-0025-PRIMARY-DEPLOYMENT.md)

The application accepts optional contact email in public registration and authorized staff create/edit forms. It preserves local-part case, canonicalizes the domain, and preserves omission versus explicit clearing. The form associates localized red feedback with the email field and retains the draft. Lifecycle actions use the shared semantic three-dot menu and existing confirmations.

The SQLCMD draft targets only `ProductFlow_Dev_ADR26_Isolated` on `c23018\MYSQL`. It extends guarded account writes with optional parameters, marks genuine OTP activations, and restricts mobile OTP and recovery at issue, verifier read, verification and reset. Restore Pending Activation uses guarded operation 26, rechecking actor, role ceiling, credential absence, invitation history and prior activation before returning the account to pending and issuing a fresh OTP invitation in the same audited transaction. Old parameter lists and receipt identifiers remain valid.

The draft adds nullable `dbo.users.email NVARCHAR(254)` and `activation_method NVARCHAR(8)` with a CHECK, plus one receipt CHECK extension. It adds two scoped read views, one procedure and individual grants to existing roles. It registers one permission, two trusted actions, two POST endpoint bindings and one ACTION menu. Independent Admin RoleMenu and RolePermission rows support the NAV-001 menu intersection. No tables, indexes, key changes, data backfill or new database identities are required. [SQLCMD draft](../migrations/drafts/0016_account_lifecycle_extensions.sql)

The dedicated assisted activation endpoint checks authentication, both trusted actions, Admin or protected Super Admin and pending staff scope. It returns unavailable for eligible requests, and the persisted menu item renders disabled with localized guidance. No new proof or credential is issued. Before enabling it, approve the independently verified recipient handoff and private password setup against the existing invitation flow. A separate policy decision is still needed for reactivating previously assisted staff whose mobiles remain unverified. Mobile OTP and recovery remain denied until actual verification.

For isolated rehearsal, obtain separate execution approval, confirm the recovery checkpoint and four matched baseline migration history entries, and quiesce application writes. Deploy the application revision with `PRODUCT_FLOW_ACCOUNT_EXTENSIONS_ENABLED` unset. In approved owner SQLCMD mode on the exact isolated database, set the session context `ACC_EXT_approved_target` to the isolated database name and run the pinned draft using stop-on-error. On failure roll back any open transaction and leave the feature disabled. After successful physical and permission checks, enable extensions in the isolated application only and complete the existing manual checks. Leave assisted credential establishment closed. Review deployment and history integration separately before primary rollout.

Offline verification passed 30 focused tests. SQL Server 2022 ScriptDom parsed 16 batches without connecting to a database. Isolated execution and manual acceptance remain pending.

Draft SHA-256 `cd62e47857a69085d5a72b1c1ab0d4313cccffcf37bc2f7d542eb47e63b162d4`. Verify this hash before any separately approved rehearsal.

#### Isolated rehearsal checkpoint

> **Historical execution record.** DB-SIMPLIFY-001 retired the isolated development workflow on December 8, 2026. Preserve the approvals, commands, results and pinned files below as evidence. Active development and explicitly authorized functional testing use ProductFlow_Dev. Deployment requires separate approval and a verified target-bound package and recovery checkpoint.

On December 6, 2026, the owner authorized execution of the pinned draft exclusively on `c23018\MYSQL`, database `ProductFlow_Dev_ADR26_Isolated`. The draft checksum matched. A read-only Shared Memory session confirmed SQL Server 2022, sysadmin authority, zero open transactions, the exact target and four completed Prisma rows with matching checksums. Both restricted database roles existed. Neither proposed user column nor `guarded.RestorePendingActivation` existed. The Windows session failed the direct-owner equality check, so it cannot execute the draft.

`RESTORE VERIFYONLY WITH CHECKSUM` passed for backup set 1003. Restore 2002 remains online with separate data and log paths and a recorded successful integrity check. Its three completed Prisma rows and absence of population audit 2010 confirm that the recovery point predates the current four-migration, title-populated state. A fresh checksummed backup and verified separate restore of the current isolated baseline are required. The draft authorization does not cover creating that recovery checkpoint. Deployment, gated browser checks and all nine manual acceptance items remain pending.

ACC-DB-EXEC-01 confirms authorization for the isolated draft and focused acceptance. The follow-up read-only query returned the same failed direct-owner gate and found no newer full backup or restore. The pinned file hash matched again. The email column and restore procedure remain absent. Execution remains blocked on a current recovery checkpoint and a qualifying direct owner session.

The owner deferred further execution work under DB-SIMPLIFY-001. Reuse this package and the recorded evidence at the consolidated delivery gate or when an essential application dependency requires deployment. The existing recovery and owner-session prerequisites still apply.

After confirming the current recovery checkpoint and quiescing isolated writes, run the following in a fresh, directly authenticated owner SSMS session using SQLCMD mode. Recheck the pinned file hash immediately before execution. Preserve the existing application connection configuration and leave Activate Without OTP disabled.

```sql
:ON ERROR EXIT
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
    THROW 51580, 'Connect to the isolated database before running the draft.', 1;
EXEC sys.sp_set_session_context
    @key=N'ACC_EXT_approved_target', @value=N'ProductFlow_Dev_ADR26_Isolated', @read_only=1;
GO
:r "D:\Develop\Coffee&Tea\Develop\Coffee-Tea\docs\migrations\drafts\0016_account_lifecycle_extensions.sql"
```

#### UI-FORM-001 first adoption

The staff create and account-detail forms use the standard outlined controls. Public registration and invited activation use the comfortable controls. The first rollout reuses the shared field styles, semantic buttons, current validation and confirmations. Existing selector search and pagination remain server-side.

Headless Chrome verified a standalone form fixture at 320px in dark RTL and 1024px in light LTR. Both showed 40px standard and 44px comfortable controls with 8px corners, visible focus, associated error text and a matching error border. Neither viewport had horizontal overflow. Optimized shared CSS measured 27,124 → 27,756 bytes and 6,151 → 6,326 bytes gzipped with the same Tailwind source inventory. A repeated six-field fixture measured 0.31 → 0.49 ms median per insertion and forced layout. These figures describe the standalone fixture. Production route timing and JavaScript bundle size remain unmeasured. The presentation change adds no runtime dependency or client component boundary. Thirteen focused provisioning and semantic-button tests, TypeScript and scoped ESLint passed.

1. **UI-FORM-UAT-01 — NOT RUN.** On `/staff/settings/accounts/create` and an authorized account detail page, verify permanent labels, required and optional cues, readable helper text and responsive field alignment. Confirm account changes still require confirmation.
2. **UI-FORM-UAT-02 — NOT RUN.** In an approved test environment on `/auth/register` and `/auth/activate`, verify comfortable controls, localized labels, keyboard focus and layout in light LTR and dark RTL. When contact email is enabled, submit an invalid address and verify red field feedback, retained input and no write.

Owner confirmation remains pending. Earlier acceptance IDs and outcomes are preserved.

#### Manual acceptance

Use authorized synthetic accounts. Retain automated evidence separately. The owner confirms acceptance after applicable mandatory checks pass.

1. **ACC-EXT-UAT-01 — NOT RUN.** At `/auth/register` and `/staff/settings/accounts/create`, register or provision without an email. Add, update and clear a valid email through authorized forms. Existing records and mobile uniqueness are preserved.
2. **ACC-EXT-UAT-02 — NOT RUN.** Submit malformed and overlong email through the form and directly through the API. Correct values persist as normalized, and unauthorized views and audit omit the address.
3. **ACC-EXT-UAT-03 — NOT RUN.** From `/staff/settings/accounts/[id]` and the proposed recipient enrollment screen, complete assisted activation for an eligible pending synthetic account. Verify private password setup, normal password sign-in, no mobile verification timestamp and no OTP or mobile recovery while unverified. Confirm the verified-mobile path still works for an eligible verified account.
4. **ACC-EXT-UAT-04 — NOT RUN.** Deny expired or replayed proofs, stale revisions, unauthorized issuers, incompatible roles and existing credentials. Verify no partial account change and correct redacted audit. Restore a never-activated inactive account to pending with a fresh invitation and no session. Verify that verified legacy accounts retain their reactivation path and that assisted accounts follow the selected rule without manufactured verification.
5. **UI-VAL-UAT-01 — NOT RUN.** Submit invalid fields in English, Persian and Arabic. Verify visible actionable text, keyboard focus, screen-reader association, preserved draft and no invalid write.
6. **UI-VAL-UAT-02 — NOT RUN.** Trigger a server field conflict or validation rejection in a confirmation dialog. Verify the relevant message stays visible and the draft can be corrected without losing context.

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

### RBAC-BUG-002 protected deactivation guidance

The account detail form previously omitted Deactivate for a flagged Super Admin without explaining how to proceed. The UC-005 service and GWP-007 deliberately reject direct deactivation of a flagged account. GWP-023 removes the flag through the protected workflow and checks under its existing lock that another active staff Super Admin remains. Deactivation after authorized flag removal continues through GWP-007 and its existing session, proof and audit rules.

The account detail page now explains the prerequisite in English, Persian and Arabic to users with deactivation permission. It links to Assignments only when current authority includes Super Admin flag management and both assignment access actions. The four focused rendering tests passed. No database or guarded procedure change is required.

1. **RBAC-BUG-002-UAT-01 — NOT RUN.** As an authorized Super Admin, open an active flagged synthetic account under Staff Settings → Accounts. Verify the explanation and Assignments link. For a synthetic target with another active Super Admin available, use the existing protected action to remove the flag, then return to the account and confirm deactivation. Verify the existing confirmation and audit behavior.
2. **RBAC-BUG-002-UAT-02 — NOT RUN.** Verify that a delegated administrator with ordinary deactivation authority sees the explanation without the protected link. Confirm that the last active Super Admin remains protected and that a regular eligible account still offers Deactivate.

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
