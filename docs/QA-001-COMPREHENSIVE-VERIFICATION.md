# QA-001 comprehensive verification

Approved by the owner on 2026-11-30. The scope includes the 100 original QA tasks, 20 FIXAUTH tasks and 17 synthetic account scenarios. The [test index](TEST-INDEX.json) holds the permanent task identifiers, names, scope and acceptance references. The [test status report](TEST-STATUS.md) records the current outcomes. QA-001 is an engineering checkpoint. Business implementation and persistence statuses remain independently assessed in the [use-case index](USE-CASE-INDEX.json).

## Execution scope

Read AGENTS.md, the project and use-case indexes, the current project report, all five approved Markdown master prompts and the UC-005, UC-006 and UC-007 implementation records. Verify the branch, integration baseline, working tree, dependencies and current test infrastructure. Inventory all implemented entities, services, repositories, protected routes, Server Actions and workflows. Preserve owner changes and invalidated evidence. Apply the mandatory clean-code workflow and record missing prerequisite scenarios as blocked. Correct focused defects and retest through normal entry points. An entire missing use case requires its own approved scope.

The task sequence covers baseline and inventory (QA-001 through QA-008), authentication (QA-009 through QA-028), authorization (QA-029 through QA-048), registration and provisioning (QA-049 through QA-064), administration (QA-065 through QA-076), entities and business workflows (QA-077 through QA-092), quality and delivery (QA-093 through QA-100) and synthetic credential authentication (FIXAUTH-01 through FIXAUTH-20).

## Incremental testing and acceptance

Follow [OPT-001](OPT-001-INCREMENTAL-TESTING.md). Use focused tests during ordinary development and comprehensive applicable regression at milestone and consolidated delivery gates.

| Metric                                                        | Minimum |
| ------------------------------------------------------------- | ------: |
| Applicable security acceptance criteria with passing evidence |    100% |
| Implemented technical entries with traceable verification     |    100% |

Code coverage measurement is optional and its percentages are informational. When measured, use a compatible Vitest provider, include applicable first-party executable source, including untested files, and report global, per-module and security-critical coverage. Exercise implementation contracts and behavioral boundaries with positive, negative, boundary, concurrency and regression assertions as applicable. Preserve meaningful domain, authentication, authorization and ownership tests. Static checks can verify purely declarative contracts. Keep production-dependent tests and owner manual acceptance separate.

## Synthetic credential acceptance

Maintain two protected Super Admins, two regular Admins, three Sellers, two Accountants, three Customers, one inactive staff, one inactive customer, one pending staff, one pending customer and one compatible multi-role staff account. Preserve existing IDs and business links. Validate normalized unique fictional numbers, classifications, roles, lifecycle, activation and linked customer references. Initialize only configured accounts with real Argon2id hashes. Pending accounts start without hashes. Inactive accounts are denied even when the correct password is submitted.

Create a private owner-readable JSON inventory with credentials, lifecycle, expected destination and ownership context. Keep it out of Git, endpoints, client bundles and deployment artifacts. Require normal credential exchange in local development and remove browser-accessible identity creation shortcuts. Verify independent sessions, affected-role behavior and local-only credential initialization and reset. Follow the [manual authentication guide](MANUAL-AUTHENTICATION-TESTING.md).

## Approved security settings

| Setting                                 | Policy                                                                                                               |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Password hash and minimum length        | Argon2id, 12 characters                                                                                              |
| OTP length, expiry, resend and attempts | Six digits, five minutes, 60 seconds, at most five attempts                                                          |
| Password failure threshold and lock     | Five attempts, 15 minutes                                                                                            |
| Access token                            | RS256, 15 minutes, trusted keys                                                                                      |
| Refresh session                         | Opaque rotating token, replay detection, absolute 24 hours                                                           |
| Session independence                    | Multiple independent sessions, account-wide revocation on password reset                                             |
| HTTP boundary                           | Secure cookie handling, exact same-origin CSRF checks, eligibility and audit                                         |
| SMS                                     | Local synthetic provider only during the freeze                                                                      |
| Authorization evaluation                | Current grants on each protected operation, request-scoped caching and mutation invalidation                         |
| Role and permission lifecycle           | Deactivate and preserve history, assignment revocation immediate                                                     |
| Grant authority                         | Read-only synchronized registry, no delegated self-grants, protected Super Admin and classification                  |
| Authorization audit                     | Preserve all events in the development process                                                                       |
| Registration and activation             | Verified mobile, normal subsequent sign-in, 10-minute purpose-bound proof grants and 24-hour invitations             |
| Account boundaries                      | Global mobile uniqueness, Customer default role, explicit authorized staff roles, staff self-registration prohibited |
| Account lifecycle                       | Deactivate and preserve history, revoke all sessions, no ordinary classification or mobile change                    |
| Local persistence                       | Replaceable JSON fixtures and shared transactional process memory                                                    |

## Integrated scenarios

- **Staff lifecycle.** Super Admin signs in with credentials, creates a staff-compatible role, assigns grants and provisions an account. The intended staff recipient verifies the number, sets the initial password, signs in and can perform only granted operations. Revoke a grant and verify the existing sessions lose authority immediately. Deactivate the account with multiple sessions and verify revoked bindings and audit.
- **Customer lifecycle.** Request and verify a registration code and create an account with the protected Customer classification and role. Sign in and verify owned profile and records, isolation against another customer and the absence of internal fields. Check the audit entries.
- **Delegation.** Verify authorized administration and deny unauthorized grants, self-grants, incompatible role changes, protected flag changes and last-active-Super-Admin violations.
- **Concurrency and transactions.** Verify registration, activation, OTP consumption, refresh rotation, assignments, permission revocation, account deactivation and order fulfillment. Check atomic commit, rollback and domain invariants.

## Evidence and delivery gate

Record stable test IDs, requirement and acceptance references, business and technical IDs, executable source and identifiers, level, category, criticality, evidence, outcomes and limitations. The supported outcomes are NOT_RUN, PASSED, FAILED, BLOCKED, NEEDS_REVIEW and NOT_APPLICABLE. Generate reports from actual results and validate references. Require traceable verification for every implemented entry in PROJECT-INDEX, including UC-005 and UC-007. Preserve independent implementation, persistence and verification status. Invalidate affected evidence after changes.

Run the installation, formatting, lint, type, Vitest, Playwright, report, documentation, standalone production and Git diff checks listed in Prompt05 and package scripts. Verify production cannot read local fixture credentials or authenticate synthetic accounts. Publish actual test counts, technical traceability, criteria and task outcomes, defect corrections, retests, blockers and owner acceptance state. Include coverage results when measured. Verify synchronized canonical Markdown and DOCX. Unresolved local requirements and incomplete security evidence keep QA-001 open.

At a milestone or consolidated delivery gate, generate local fixtures and synchronize project documentation, then run `npm run test:quality` for static, tooling and standalone-build evidence. Run `npm test -- --reporter=default --reporter=json --outputFile=test-results/vitest-results.json`. Install Chromium or set `PLAYWRIGHT_CHANNEL` to an installed supported browser, set `PLAYWRIGHT_JSON_OUTPUT_FILE=test-results/playwright-results.json` in the environment, and run `npm run test:e2e -- --reporter=list,json`. Generate the consolidated report with `npm run test:report` and independently validate references with `npm run test:check`. Keep focused execution records separate from full-suite evidence.

The optional `npm run test:coverage` command instruments an isolated build and combines Vitest, Playwright, server and tooling counters. The regular production build uses its own output directory and compiles without instrumentation.

Preserve the SQL Server and Prisma freeze and exact fake-data markers. Production credentials, real SMS, database creation or connections, migrations, Prisma db push and database seeds require separate approval. Commit, push, remote branch, pull request, merge and tag also require separate approval. Stop at the consolidated delivery gate before UC-008.
