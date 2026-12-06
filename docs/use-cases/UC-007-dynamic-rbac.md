# UC-007 Dynamic RBAC and authorization

### Delegated assisted activation

ACC-EXT-D06 restricts assisted staff activation to approved Admin roles and protected Super Admin accounts. UC-005 proposes a dedicated trusted action and permission, plus existing staff provisioning and target-scope authority. Staff issuance and recipient proof redemption have separate authorization. Preserve protected accounts, delegated limits, audit and role assignment history. Registry deployments and role grant changes require separate authorization. [UC-005 account lifecycle specification](UC-005-account-provisioning.md#account-lifecycle-and-validation-implementation-specification)

## A. Executive summary

The isolated implementation reads current grants from SQL Server and uses guarded procedures for approved role, assignment and Super Admin changes with durable audit. The live isolated suite verified current grants and role creation. Permission-definition and retention maintenance remain deferred. Production verification and the final isolated acceptance rerun are pending. [DB-R06 status](../database/DATABASE-CLOSURE-001.md)

All 46 approved local tasks are complete. The current inventory has 5 of 33 business use cases implemented (15.2%), 10 of 14 technical entries implemented and 4 partial, and 14 clean-code entries verified.

Implementation started from `develop` at `ff79745`. The authentication implementation from `4da4144` passed its pull request checks and merged in PR #6. [Authentication prerequisite](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/6)

UC-007 passed CI and merged in [PR #7](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/7). UC-005 registers independent account administration actions and shares transaction-level flag and delegated role protections. [Account provisioning](UC-005-account-provisioning.md)

FIXAUTH exercises these permissions after ordinary credential sign-in. QA-001 adds integrated provisioning, permission revocation in active sessions and independent Admin and Super Admin checks. [Current QA-001 evidence](../TEST-STATUS.md)

## B. Approved task execution

| Task    | Status    | Evidence or remaining work                                                                                                                           |
| ------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| RBAC-01 | COMPLETED | Reviewed the classified fixture directory, both UC-006 providers, guards, order and catalog services and the affected source tags.                   |
| RBAC-02 | COMPLETED | Mapped implemented staff entry, dashboard, catalog, order, invoice, customer and settings operations. Public browsing uses public policy.            |
| RBAC-03 | COMPLETED | Reused User, Role and AccountType. Added permissions, unique assignment relationships, active action bindings and audit records.                     |
| RBAC-04 | COMPLETED | Added typed committed snapshot and transaction ports over the shared Unit of Work contract.                                                          |
| RBAC-05 | COMPLETED | Added executable action, current authority context and typed failure contracts. Existing business services continue to enforce their resource rules. |
| RBAC-06 | COMPLETED | Centralized executable requirements, classifications, protected flag action and grant-administration capabilities. Reused the approved local gate.   |
| RBAC-07 | COMPLETED | Permission grid uses allowlisted server search, filtering, stable sort and bounded pages with counts.                                                |
| RBAC-08 | COMPLETED | Added validated permission creation, metadata edits and history-preserving deactivation. Mapped permissions are protected.                           |
| RBAC-09 | COMPLETED | Role grid supports active state, classification and bounded list queries.                                                                            |
| RBAC-10 | COMPLETED | Added compatible role creation, metadata editing and deactivation with stable codes and history.                                                     |
| RBAC-11 | COMPLETED | Added user-role assignment and revocation for existing accounts with compatibility and duplicate safeguards.                                         |
| RBAC-12 | COMPLETED | Added role-permission assignment and revocation with active classification and effective grant checks.                                               |
| RBAC-13 | COMPLETED | Enforced current grant scope, self-grant and affected-holder checks. Reserved further grant-administration delegation to Super Admin.                |
| RBAC-14 | COMPLETED | Serialized unique relationship changes and retained stable pair IDs and audit history across reassignments.                                          |
| RBAC-15 | COMPLETED | Added the authoritative executable action registry, independent of route names.                                                                      |
| RBAC-16 | COMPLETED | The controlled local initializer synchronizes and validates exact mappings and records the event.                                                    |
| RBAC-17 | COMPLETED | Registry reads are authorized and immutable through the settings interface and endpoints.                                                            |
| RBAC-18 | COMPLETED | Active compatible roles yield an effective permission union. Inactive or revoked grants contribute no access.                                        |
| RBAC-19 | COMPLETED | Shared server authorization checks the verified session identity, current classification, mapped action and grants.                                  |
| RBAC-20 | COMPLETED | Unknown, inactive and invalid mappings, inconsistent assignments and unavailable dependencies deny access.                                           |
| RBAC-21 | COMPLETED | Preserved owner scope, allocation checks, order revision and transition rules and scoped invoice downloads.                                          |
| RBAC-22 | COMPLETED | Retained server-side audience projections and stock-sensitive query constraints. Cost and profit remain server-side.                                 |
| RBAC-23 | COMPLETED | Re-evaluates each protected operation without caching grants. Sensitive order writes hold a stable grant boundary.                                   |
| RBAC-24 | COMPLETED | Active staff flag bypasses ordinary grants after current account, classification and action validation.                                              |
| RBAC-25 | COMPLETED | Flag updates require current Super Admin, target active staff and commit with audit.                                                                 |
| RBAC-26 | COMPLETED | Serialized flag changes preserve the last active classified Super Admin. Future account deactivation and reclassification must reuse the invariant.  |
| RBAC-27 | COMPLETED | Successful changes commit with redacted audit. Verified rejected attempts are recorded after rollback.                                               |
| RBAC-28 | COMPLETED | Exact-origin mutations use bounded JSON and strict schemas. The actor is revalidated after entering the transaction.                                 |
| RBAC-29 | COMPLETED | Seeded transactional process memory from existing account and role IDs. Production access fails closed.                                              |
| RBAC-30 | COMPLETED | Composed current authority and account adapters server-side for both existing identity providers.                                                    |
| RBAC-31 | COMPLETED | Staff and customer guards require current grants and preserve classification and customer ownership.                                                 |
| RBAC-32 | COMPLETED | Applied action grants to order pages and mutations, catalog selection and presentation, dashboard metrics and invoice downloads.                     |
| RBAC-33 | COMPLETED | Derives staff and settings navigation from current actions.                                                                                          |
| RBAC-34 | COMPLETED | Role settings use ServerDataGrid, localized forms and confirmation.                                                                                  |
| RBAC-35 | COMPLETED | Permission settings support definition changes and filtered affected-role inspection.                                                                |
| RBAC-36 | COMPLETED | Assignment settings administer existing users, role grants, revocations and the protected staff flag.                                                |
| RBAC-37 | COMPLETED | The settings registry exposes current mapping status and a read-only grid.                                                                           |
| RBAC-38 | COMPLETED | Persian, Arabic and English use the shared layout, themes, keyboard focus, responsive tables and Jalali dates.                                       |
| RBAC-39 | COMPLETED | Registry and classification unit tests exercise stable codes, fail-closed inputs and current flag evaluation.                                        |
| RBAC-40 | COMPLETED | Integration tests exercise role unions, same-session revocation, unique mutations, audit and serialized grant changes.                               |
| RBAC-41 | COMPLETED | Tests cover attempted escalation, protected flags, malformed mappings, data projection, ownership and FIFO.                                          |
| RBAC-42 | COMPLETED | All 21 browser tests passed, including live revocation, localized registry, production denial and existing workflows.                                |
| RBAC-43 | COMPLETED | Consolidated scoped review, dependency direction, source, documentation, build and test checks passed.                                               |
| RBAC-44 | COMPLETED | Draft 0010 describes SQL Server identities, relationships, synchronization, and transactional safeguards.                                            |
| RBAC-45 | COMPLETED | Updated the canonical policy, scoped indexes, architecture, fake-data records and delivery documentation.                                            |
| RBAC-46 | COMPLETED | Generated the project report, recorded test evidence and prepared the local branch for owner review.                                                 |

## C. Affected implementation

- Added a dedicated `dynamic-authorization` technical entry. It lists the new domain entities, contracts, services, validators, infrastructure, composition, REST and settings files and their tests. [Technical index](../../PROJECT-INDEX.json)
- Modified current account and authentication composition, the development authentication reader and session-aware staff and customer guards. The credential and token contracts, configured UC-006 lifetimes and approved identity IDs are preserved.
- Replaced hardcoded ordinary role checks in the staff, customer, order, invoice, catalog and seller-filter paths. Reused the account classifier, protected reference repository, order pricing and FIFO, customer projections, shared grid and confirmation components and Unit of Work.
- Reopened scoped technical entries where behavior or documentation changed. The initial clean-code review and unrelated entries retain the established evidence. The affected scope has no open or resolved `@refactor` IDs from this task.
- The Roles grid shows independent Persian and English title columns. Roles, permissions and assignments use the shared row action menu with their existing grants and confirmations. [UI-GRID-001 and owner checklist](../architecture/UI-GRID-001.md)
- Role permissions opens the selected role in the dedicated Role Permissions tab. Role Permissions and Account Roles each use one searchable grid for assigned and unassigned entries. Read-only role details and authorized counts refresh after confirmed changes. [RBAC-002 ASN-01–27](../database/ADR-24-TYPE-CLASSIFICATION.md#asn-acceptance-checklist)

## D. Authorization security

| Boundary                     | Rule and local evidence                                                                                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grant evaluation and caching | Current action, account classification, mappings and grant union are resolved for each protected operation. No persistent grant cache exists.                                                      |
| History and revocation       | Role and permission deactivation retain rows. Revoked assignments take effect on the next operation and preserve stable relationship IDs.                                                          |
| Delegation                   | Grant ceiling, compatible classification, attached-role and affected-user checks prevent direct and indirect self-grants. Super Admin delegates grant administration.                              |
| Super Admin                  | Only an active classified staff account may exercise the flag. Scope and business controls still apply. Concurrent demotions preserve an eligible administrator.                                   |
| Resource and field access    | Order reads and invoices use server ownership scopes. Stock and FIFO enforce seller allocations. Approved audience projections control customer and public fields and reject sensitive query keys. |
| Registry                     | Controlled startup synchronization binds source actions to stable permission codes. Invalid mappings fail closed. Settings expose inspection and a retained synchronization event.                 |
| Audit and isolation          | Atomic grant and audit writes, redacted rejection audit and independent audit access. Synthetic authorization is restricted to enabled loopback development.                                       |

## E. Quality gates

| Check                                                               | Result                                                                                                                                                                                                      |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --prefer-offline --no-audit --no-fund`                      | Passed with 466 packages in an isolated Windows checkout.                                                                                                                                                   |
| `npm test`                                                          | 130 unit and integration tests passed, including 11 new authorization tests. Preserved synchronous validation for malformed order commands after the initial regression.                                    |
| `npm run build`                                                     | Passed in the isolated checkout.                                                                                                                                                                            |
| `npm run test:e2e -- --workers=1 --timeout=120000 --max-failures=1` | 21 passed on installed Chrome. The first run returned 503 for a denied request across Next.js route bundles. The correction restores 403. The test-owned listeners were stopped to finish Windows teardown. |
| Format, ESLint, TypeScript, dependency direction and Git diff       | Passed. Scoped source and new-file review found no secrets, conflict markers or open refactoring tags.                                                                                                      |
| `npm run docs:code:check`                                           | Passed source and index references, TypeDoc and four tooling tests after correcting a TypeDoc export warning and restricting business document references to use-case documents.                            |
| `npm run docs:status` and `npm run docs:check`                      | Passed report freshness and all five DOCX sync checks. Prompt01 DOCX was regenerated.                                                                                                                       |
| SQL Server, production integrations and UC-007 GitHub CI            | Await approved production dependencies or authorized branch delivery. Local browser coverage includes production denial of synthetic access.                                                                |

## F. Documentation and tracking

Prompt01 v0.0.3 records the approved security configuration and the Admin-only default. Updated the business and technical indexes, authorization and authentication architectures, dependency and transaction documentation, fake-data inventory, README and changelog. Draft 0010 documents the database design under the execution freeze. [Architecture](../architecture/AUTHORIZATION.md) · [Status evidence](../PROJECT-STATUS-EVIDENCE.json) · [Draft 0010](../migrations/drafts/0010_dynamic_rbac_draft.sql)

## G. Decisions, risks and blockers

- The owner confirmed that Admin-only accounts need explicit seller-order delegation. Existing actor IDs, draft and stock behavior are preserved.
- The current implementation restricts further delegation of grant-administration capabilities and protects the grants of other grant administrators against indirect escalation.
- Grant state and authorization audit are retained in a single process and reset on restart. Production requires owner-approved SQL Server design and execution, durable audit and retention policy, restricted registry synchronization, and verified UC-006 identity and session dependencies.
- Account provisioning and lifecycle rules belong to UC-005. Apply the protected account invariant inside its future account transaction.

## H. Proposed GitHub delivery

The local branch is `feature/uc-007-dynamic-rbac` from `develop` at `ff79745`. The proposed commit is `feat: implement dynamic RBAC and authorization`. The proposed pull request targets `develop`. Commit, remote delivery, pull request and merge require the applicable owner approvals. Local catalog images are outside the reviewed changes.

The review covers 44 modified tracked files and 31 new scoped files. The six pre-existing untracked catalog files remain local.
