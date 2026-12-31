# Product Flow project status

Generated from [USE-CASE-INDEX.json](USE-CASE-INDEX.json), [PROJECT-INDEX.json](../PROJECT-INDEX.json) and [recorded evidence](PROJECT-STATUS-EVIDENCE.json). Run `npm run docs:status` after updating these inputs.

## Repository snapshot

- Repository `Mahdy-Ranaie/Coffee-Tea`.
- Inspected branch `feature/account-lifecycle` from `develop` at `991442d73f094b4d38139b53ed112cb57cd62ef6`. This report includes the current working-tree inventory and documentation.
- Report generation date 2026-12-31.
- Technical index schema 2. Business inventory schema 1.
- Canonical prompt versions `prompt01` v0.0.25, `prompt02` v0.0.8, `prompt03` v0.0.4, `prompt04` v0.0.7, `prompt05` v0.0.38.

## Business implementation

| Total | Implemented | Partial | Planned | In progress | Blocked | Remaining | Complete |
| ----- | ----------- | ------- | ------- | ----------- | ------- | --------- | -------- |
| 33    | 5           | 10      | 14      | 0           | 4       | 28        | 15.2%    |

Completion is the implemented count divided by the registered total. Remaining includes partial, planned, in-progress and blocked use cases. An implemented local slice may depend on future production work.

Proposed priorities use P1 for prerequisites or near-term workflow completion, P2 for dependent core workflows and P3 for later roadmap work.

### Public experience

- `UC-001` Open the localized shop and choose an application area (`IMPLEMENTED`, P2)
- `UC-002` Choose language, display mode and content color (`IMPLEMENTED`, P2)

### Catalog and media

- `UC-003` View a published product detail (`PLANNED`, P2)
- `UC-004` Browse and present the multi-view product catalog (`IMPLEMENTED`, P2)
- `UC-008` Maintain products, categories, variants and units (`PLANNED`, P2)
- `UC-009` Configure price lists, offers, discounts, taxes and charges (`PLANNED`, P2)
- `UC-010` Manage owner-supplied product media (`PARTIAL`, P2)

### Identity and access

- `UC-005` Register customer accounts and provision staff accounts (`PARTIAL`, P1)
- `UC-006` Sign in, recover access and manage an authenticated session (`PARTIAL`, P1)
- `UC-007` Manage roles and authorize protected actions (`PARTIAL`, P1)

### Purchases and inventory

- `UC-011` Maintain suppliers and record purchase orders (`PLANNED`, P2)
- `UC-012` Receive purchases and record supplier invoices (`PLANNED`, P2)
- `UC-013` Transfer stock and manage seller allocations (`PLANNED`, P2)
- `UC-014` Inspect stock and record inventory adjustments (`PLANNED`, P2)

### Customers and balances

- `UC-015` Maintain customer profiles, groups and notes (`PLANNED`, P2)
- `UC-016` Maintain reported outstanding balances and credit references (`PARTIAL`, P2)
- `UC-017` Review and approve customer reliability levels (`BLOCKED`, P2)

### Orders and invoices

- `UC-018` Create, quote and revise customer order drafts (`PARTIAL`, P1)
- `UC-019` Record acceptance and submit an order for review (`IMPLEMENTED`, P1)
- `UC-020` Review, fulfill and cancel orders (`PARTIAL`, P1)
- `UC-021` Create and deliver final invoice documents (`PARTIAL`, P2)
- `UC-022` Share a draft revision for customer review (`PLANNED`, P2)
- `UC-023` Amend an approved order with a revision history (`PLANNED`, P2)
- `UC-024` Process returns and correct completed orders (`BLOCKED`, P2)

### Customer portal

- `UC-025` View the signed-in customer's own profile (`IMPLEMENTED`, P2)
- `UC-026` Review order history and invoices in the customer portal (`PARTIAL`, P2)

### Customer club

- `UC-027` Manage memberships, loyalty rules and rewards (`PLANNED`, P3)
- `UC-028` Earn, redeem, reverse and expire loyalty points (`BLOCKED`, P3)
- `UC-029` View membership, points and rewards (`PLANNED`, P3)

### Reporting and expenses

- `UC-030` Record and categorize shop expenses (`PLANNED`, P3)
- `UC-031` Inspect authorized dashboards and operational reports (`PARTIAL`, P3)
- `UC-032` Review order profitability and shop net profit (`BLOCKED`, P3)
- `UC-033` Export and print authorized reports (`PLANNED`, P3)

## Milestone progress

| Milestone                  | Implemented | Partial | Planned | In progress | Blocked | Current evidence                                                                                                                                                                                         |
| -------------------------- | ----------- | ------- | ------- | ----------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 Foundation              | 0           | 0       | 0       | 0           | 0       | Baseline delivered with synthetic data, localized shells, shared grid and confirmation, repository contracts, Docker configuration and CI.                                                               |
| 02 Initial UI              | 2           | 0       | 0       | 0           | 0       | Localized area entry, theme controls and core accessible layouts are present. Planned feature screens will extend this shared UI.                                                                        |
| 03 Authentication and RBAC | 0           | 3       | 0       | 0           | 0       | Primary guarded SQL Server sign-in, sessions, RBAC and account onboarding passed focused acceptance. Production SMS, key provisioning and deployed verification remain separate.                         |
| 04 Products and media      | 1           | 1       | 3       | 0           | 0       | The SQL Server-backed catalog is verified. Product and pricing management forms, product details and the media pipeline remain open.                                                                     |
| 05 Purchases and inventory | 0           | 0       | 4       | 0           | 0       | The seller order slice consumes SQL Server inventory and records FIFO deductions. Purchasing, receiving, transfers and inventory administration remain planned.                                          |
| 06 Customers               | 1           | 1       | 1       | 0           | 1       | Read-only profile and credit warning reads use SQL Server. Signed-in profile acceptance, customer management, balance maintenance and reliability remain open.                                           |
| 07 Orders                  | 1           | 4       | 2       | 0           | 1       | Seller drafts, acceptance, administrative transitions, FIFO and invoice snapshots use SQL Server. PDF, secure links, later amendments and returns remain open. ORD-UI-01 through ORD-UI-07 are deferred. |
| 08 Customer Club           | 0           | 0       | 2       | 0           | 1       | Membership, rewards, point postings and the customer club portal are pending.                                                                                                                            |
| 09 Reports and dashboard   | 0           | 1       | 2       | 0           | 1       | The local staff dashboard links order counts to filters. The broader dashboards, reports, expenses and exports remain open.                                                                              |
| 10 Hardening               | 0           | 0       | 0       | 0           | 0       | Foundation checks already run in CI. Full application performance, accessibility, security and deployment verification belong to the hardening milestone.                                                |

Counts use each workflow's primary milestone. Foundation and hardening also have engineering deliverables that fall outside the business inventory.

## Technical implementation and clean-code verification

The technical index registers 15 entries. Implementation statuses `implemented` 10, `partial` 5.

Clean-code statuses `VERIFIED` 12, `NEEDS_REVIEW` 3. The initial review uses standard `0.0.2`. See the [technical index](../PROJECT-INDEX.json) for per-entry evidence.

Open refactors 0.

Resolved refactors 2.

- `REF-001` in `seller-orders`. Share draft limits between the order editor and server validation.
- `REF-002` in `development-workflow`. Clarify deterministic DOCX generation and run Prettier on the generator.

## Persistence and production readiness

Business persistence statuses `NONE` 1, `BROWSER_COOKIES` 1, `DEFERRED` 19, `SQL_SERVER` 12.

Business verification evidence `LOCAL_CHECKS_RECORDED` 7, `NO_EVIDENCE` 18, `PARTIAL_EVIDENCE` 8.

The inventory records 12 SQL Server-backed use cases.

The [fake-data inventory](FAKE-DATA-TRACKING.md) tracks synthetic records, adapters and migration drafts. The database freeze applies to all milestones. Production readiness depends on verified authorized persistence and the relevant production checks.

## Recorded quality checks

- **GIT-DELIVERY-024**. 55 focused tests passed across seven offline suites. TypeScript, scoped ESLint, formatting and static checks of 0027 passed. Nine migration and catalog hashes matched the shared record. The 0024 and 0027 SQL files differ only by the approved batch boundary.
- **GIT-DELIVERY-019**. 35 focused offline checks passed across five suites. The 0019, 0022 and 0023 hashes matched. TypeScript, scoped ESLint, formatting, project indexes and existing DOCX synchronization passed.
- **GIT-DELIVERY-011**. Isolated Customer status checks passed 13 focused cases and two physical key checks. TypeScript, scoped ESLint, TypeDoc, Prisma generation, project indexes and DOCX synchronization passed. All three SQL artifacts matched their recorded bytes.
- **GIT-DELIVERY-007**. Verified 385 preservation files and 48 active migration pins. Passed 13 governance tests, 120 QA references, project and efficiency reports and all five DOCX synchronization and XML checks. Reused the prior application regression evidence.
- **GIT-DECOMPOSE-001 first delivery**. December 21, 2026: GIT-DECOMPOSE-001 Delivery 1 prepared on feature/db-development-policy at live remote develop d516006, confirmed using git ls-remote without fetch. Full original 330-path snapshot (139 modified, 191 untracked, zero staged), eight separately held files, 263 private ignored paths, 23 committed-history refs verified and original HEAD/index/status unchanged. All 25 preserved SHA-256 pins and non-writing proposed Git filtered blob hashes match; two exact Category attributes and seven exact-path manifest exclusions PASS, all seven JSON parses PASS, adjacent Unit manifest remains checked. Primary ProductFlow_App runtime and ProductFlow_GuardedWriter executor are strictly separated; owner sa rejected through both role URLs and runtime alias; the existing owner administration path remains separate. No DB access. Offline npm ci initially hit Windows ampersand-path lifecycle failure; retry npm ci --offline --ignore-scripts installed 634 packages, direct Prisma 7.8 client generation PASS. 36/36 affected tests across five suites PASS (config, separate pool, receipt, authorization, authentication), 24/24 offline Node tooling tests PASS including seven ADR-26 package assertions on this reconstructed develop baseline. Historical two later-branch ADR-26 failures remain preserved. ESLint, full Prettier, Next typegen, TypeScript, TypeDoc, 15 technical entries/33 use cases and 120 QA references PASS. Production Next build PASS; synthetic fixture isolation checked 66 traces and 1200 artifacts PASS. No live verification or Git commit; original ignored configuration remains unchanged.
- **ADR-26 connection policy**. Twelve focused tests passed. SQL Server 2022 syntax parsing passed for all nine package SQL files. All 64 in-memory transport cases and all seven frozen and six additive checksums passed. No connection or migration was attempted for this revision.
- **DB-R02 and DB-R03**. Focused offline SQL and package checks, Prisma 7.8.0 schema validation and generated master prompt synchronization passed. All seven frozen and six additive checksums match. The initial 41-table, 72-FK, 413-row migration and all 60 QA-002 scenarios are unchanged.
- **DB-FIX-001**. Reused eight passing focused tests and Prisma 7.8.0 schema validation. Verified all seven file checksums and byte parity for migration SQL, Prisma schema, fixture inputs and all 60 QA-002 scenarios. The owner reported that live migrate status passed the provider check without P3019, connected over TLS, authenticated and found the single unapplied migration 20261201000100_db001_initial.
- **ADR-25**. Reused 11 passing focused Node tests. Both SQL generators and all seven SHA-256 checks passed. Git baseline comparison verified exact guard-only changes in the migration, all five target guards, unchanged physical definitions and fixtures, prior ADR and SYNC-001 records, and all 60 QA-002 scenarios.
- **Master prompts**. The repository generator check passed. ZIP and OOXML validation confirmed the versions and ADR-25 text in both updated DOCX files.
- **Runtime baseline**. Reused the ADR-25 application baseline. Isolated offline npm ci with 481 packages, formatting, ESLint, TypeScript, 168 Vitest tests, QA inventory validation for 120 references, the inward dependency check, the standalone production build, fixture isolation and 30 Chrome Playwright tests passed.
- **DB-R08 consolidated pre-commit**. The production build, TypeScript, repository ESLint, scoped Prettier, project documentation and canonical Word synchronization passed. Offline clean dependency install validated the lockfile with lifecycle scripts skipped. The reopened primary-only loopback catalog returned HTTP 200 after the SQL Server adapter was externalized in Next.js. Reused the primary live workflow, HTTP and browser acceptance, 60 scenario records and 15 approved hashes.
- **DATA-SYNC-001 final acceptance**. Reused 47 focused offline tests, two read-only primary Prisma tests, browser catalog parity, the production build, TypeScript, ESLint and measured PERF-001 results. The owner accepted the completed data reconciliation and the unavailable Prompt05 page-level Word check.

## GitHub findings

- Merged into develop at 991442d73f094b4d38139b53ed112cb57cd62ef6. The merged tree matches the approved source and the 0019, 0022 and 0023 artifacts. [Pull request #29](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/29)
- Merged into develop at 07a56463aaecf1fa0300bafdf393530d2d991b0d after Foundation checks passed. This merge is the Delivery 04 baseline. [Pull request #28](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/28)
- Merged into develop at 3347ca68e9a190395d136c1da9dab7213a4dbd0d. The approved 14-file tree matched and Foundation quality checks passed. [Pull request #27](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/27)
- Merged into develop. The merge preceded PR #27. [Pull request #26](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/26)
- The inspected local origin/develop history records the ADR-25 merge at 6515855. [Pull request #15](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/15)
- The local origin/develop reference points to merge bc1bb27. Its tracked tree matches the previous local HEAD at 00ff897. [Pull request #14](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/14)
- Merge bac283f was the baseline for preparing DB-EXEC-001. [Pull request #13](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/13)
- Merged into develop at d89e2e0. The inspected local commit has identical tracked content before the DBF changes. [Pull request #11](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/11)
- Merged at 291346b. The local feature branch is one merge commit behind develop with identical committed content. [Pull request #9](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/9)
- UC-007 merged into develop at 2ce317a, integrating verified dynamic authorization. [Pull request #7](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/7)
- PR #7 passed all checks, including browser tests. UC-005 records its own scoped local evidence. [UC-007 Foundation quality checks](https://github.com/Mahdy-Ranaie/Coffee-Tea/actions/runs/46387371043)
- UC-006 merged into develop at ff79745. GitHub comparison confirms the verified commit is part of this baseline. [Pull request #6](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/6)
- PR #6 passed the UC-006 authentication checks. [UC-006 Foundation quality checks](https://github.com/Mahdy-Ranaie/Coffee-Tea/actions/runs/46381005812)
- The use-case inventory and report workflow merged into develop at c49aa01, before UC-006. [Pull request #5](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/5)
- The earlier PR #5 GitHub Actions run passed for the use-case inventory and report workflow. [Baseline Foundation quality checks](https://github.com/Mahdy-Ranaie/Coffee-Tea/actions/runs/46314278019)

## Changes since the previous report

Previous report GIT-DELIVERY-019 role regrant.

- GIT-DELIVERY-024 prepared the Account lifecycle package from the PR #29 merge. The existing guarded application paths remain in place. Both development freezes remain active.
- GIT-DELIVERY-019 prepared the approved role regrant artifacts and focused tests after PR #28. The existing guarded adapter remains compatible. The functional and Inventory freezes remain active.
- PROJECT-ISOLATION-001 closed as contextual contamination only. Three unrelated prompts caused no attributable Coffee-Tea technical changes. All 447 legitimate local paths were preserved. No rollback or restoration was required.
- GIT-DELIVERY-011 reconciled PR #27 and prepared the Customer integer status delivery. The original PR creation authorization and retrospective merge acceptance are recorded separately.
- GIT-DELIVERY-007 registers OPT-003 and OPT-004. The active development tree retains later functional changes. This report uses the isolated develop baseline.
- December 21, 2026: GIT-DECOMPOSE-001 Delivery 1 prepared on feature/db-development-policy at live remote develop d516006, confirmed using git ls-remote without fetch. Full original 330-path snapshot (139 modified, 191 untracked, zero staged), eight separately held files, 263 private ignored paths, 23 committed-history refs verified and original HEAD/index/status unchanged. All 25 preserved SHA-256 pins and non-writing proposed Git filtered blob hashes match; two exact Category attributes and seven exact-path manifest exclusions PASS, all seven JSON parses PASS, adjacent Unit manifest remains checked. Primary ProductFlow_App runtime and ProductFlow_GuardedWriter executor are strictly separated; owner sa rejected through both role URLs and runtime alias; the existing owner administration path remains separate. No DB access. Offline npm ci initially hit Windows ampersand-path lifecycle failure; retry npm ci --offline --ignore-scripts installed 634 packages, direct Prisma 7.8 client generation PASS. 36/36 affected tests across five suites PASS (config, separate pool, receipt, authorization, authentication), 24/24 offline Node tooling tests PASS including seven ADR-26 package assertions on this reconstructed develop baseline. Historical two later-branch ADR-26 failures remain preserved. ESLint, full Prettier, Next typegen, TypeScript, TypeDoc, 15 technical entries/33 use cases and 120 QA references PASS. Production Next build PASS; synthetic fixture isolation checked 66 traces and 1200 artifacts PASS. No live verification or Git commit; original ignored configuration remains unchanged.
- Consolidated delivery moved to feature/consolidated-application-delivery at the verified origin/develop base. The branch switch preserved all 173 preexisting working-tree entries byte-for-byte, including six excluded catalog images. The delivery remains unstaged.
- The consolidated browser gate failed in the clean fixture snapshot. Saved reports show an obsolete mixed-case assertion after a normalized demo save and additional sign-in or navigation timeouts. Master prompt DOCX copies matched their Markdown and passed OOXML structure checks. Page-level rendering was unavailable. No manual acceptance status was advanced.
- Focused delivery follow-up on December 7 passed all 253 offline tests, 17 tooling tests, ESLint, TypeScript and TypeDoc. The demo browser test verifies mixed case after a failed save and lowercase after success. The staff lifecycle test selects the normalized role label. Previously affected scenarios passed independently with one worker, then Playwright reported all 32 cases passing in the full one-worker fixture regression. The preceding run's sign-in timeouts were not reproduced.
- On December 7 the owner accepted unavailable DOCX page-level visual verification as a one-time exception for the consolidated application delivery. Markdown synchronization and OOXML structure checks passed. Visual verification is recorded as unavailable. Future deliveries retain their normal verification requirements.
- Reviewed Create Account email visibility. Optional contact email exists in the form source and is intentionally omitted while the account extension flag is unset and ACC-DB-EXEC-01 is deferred. The local route redirected anonymous access to sign-in. Signed-in owner acceptance remains pending.
- Registered DASHBOARD-001 under NAV-001, RBAC-002 and UC-031. The nine existing staff report items are inventoried and scheduled with NAV-001. Implementation and owner acceptance remain pending.
- DB-SIMPLIFY-001 closed discretionary database engineering. The owner verified isolated Prisma status and the restricted single-pool access check, then completed guarded role procedure deployment and title population. Signed-in application acceptance and primary rollout remain separate. See docs/database/MULTILINGUAL-DATA-001.md.
- The owner superseded the ADR-26 dual application connection requirement. The single-login development rollout begins in the isolated database. Existing primary deployment, data and permissions remain in force. ML-EXEC-01 is complete and the isolated owner access batch precedes ML-EXEC-02 and ML-EXEC-03.
- The owner retained the sequence MULTILINGUAL-001 → PROFILE-001 acceptance → NAV-001 → RBAC-002 → UC-008 → UC-009 → UC-015 → remaining business workflows. DB-SIMPLIFY-001 now directs independent application work to proceed while blocked deployments wait for the consolidated delivery gate or an essential dependency. Deployment-dependent functionality retains its gates. All applicable future management forms require bilingual title support.
- ACC-DB-EXEC-01 is deferred under DB-SIMPLIFY-001. The pinned package, approvals and preflight evidence remain available. Direct owner authentication and a verified recovery checkpoint for the current isolated baseline remain mandatory before execution.
- Reconciled the outstanding work against recorded implementation and acceptance. The repository snapshot is the prior recorded inspection. No new Git inspection, application test or database operation ran during reconciliation.
- PROFILE-001 shipped its local read-only implementation. Ownership, field allowlists and primary SQL projections passed focused checks. Signed-in browser UAT and owner acceptance remain pending.
- MULTILINGUAL-001 isolated schema and all four history checksums were verified. Owner population evidence records 132 rows, 264 title values and audit 2010. The confirmed single-pool connection remained isolated from other business databases. Manual title-enabled acceptance and primary rollout remain open.
- Recorded the ORD-UI-01 through ORD-UI-07 deferral and identified missing management forms under UC-008, UC-009 and UC-015. See docs/database/IMPROVEMENT-SESSION.md and docs/USE-CASE-INDEX.json.
- DATABASE-CLOSURE-001 completed on December 5, 2026. DB-R01 through DB-R08 completed and the owner accepted all 15 DATA-SYNC-001 requirements. All 413 approved seed rows match. The owner accepted the current SQL values for customers 5 and 11 and retained the four historical test orders and dependents. Normal primary SQL Server application writes are authorized. PERF-001 acceptance and measured evidence are preserved. See docs/database/DATA-SYNC-001.md.
- Synchronized to develop at 3a0c71f after PR #17 merged.
- Recorded the verified isolated restore and blocked DB-R04 migration attempt, and prepared the DB-R05 and DB-R06 offline handoffs.
- Updated the ADR-26 and DB-ACCESS-001 owner connection checks, additive checksum manifest, Prompt01 and Prompt05, and the matching Word copies.
- DB-R06 and DB-R07 completed under the focused isolated SQL Server criteria. The owner verified F02 history, all three migration checksums and up-to-date Prisma 7.8.0 status. The owner authorized DB-R08 primary execution. The owner verified the primary recovery checkpoint and separate restore rehearsal. The owner completed primary mapping, ADR-26, synthetic enrollment, F02, migration history and guarded grants. Both restricted primary Prisma connections, primary SQL-only workflow checks and Admin menu UAT passed. The owner verified the final checksummed backup on December 5, 2026. Normal application writes reopened on ProductFlow_Dev. Formal database closure acceptance now includes DATA-SYNC-001. GitHub delivery remains pending.

## Recommended implementation sequence

This order is a proposal. The master prompts govern approved requirements. Dependencies in the inventory describe workflow prerequisites. Existing local slices can use synthetic substitutes during the freeze.

1. `UC-025` **View the signed-in customer's own profile**. Complete the four PROFILE-001 signed-in checks using existing classification labels. Verify title-enabled classification separately with MULTILINGUAL-001. Follow with NAV-001 and RBAC-002 before management form implementation.
2. `UC-031` **Inspect authorized dashboards and operational reports**. Implement DASHBOARD-001 with NAV-001 and RBAC-002. Reuse the existing seller-owned order report and keep additional report families in their existing roadmap.
3. `UC-008` **Maintain products, categories, variants and units**. After NAV-001 and RBAC-002, build bilingual catalog management before management of prices, owner media and inventory.
4. `UC-009` **Configure price lists, offers, discounts, taxes and charges**. Follow UC-008 with bilingual pricing management where applicable. Confirm real-use pricing and tax policy and reuse seller pricing contracts.
5. `UC-015` **Maintain customer profiles, groups and notes**. Follow UC-009 with authorized customer, contacts, addresses, groups and notes management over the existing UC-005 ownership and SQL Server read paths. Apply bilingual titles to eligible display fields.
6. `UC-005` **Register customer accounts and provision staff accounts**. Resolve assisted reactivation and secure recipient handoff, then review the minimal account package and preserve separate database authorization. Reuse accepted provisioning evidence and retain the production SMS dependency.
7. `UC-006` **Sign in, recover access and manage an authenticated session**. Plan purpose-specific verified-mobile gates before UC-005 assisted activation. Retain the production SMS, trusted key and request-source dependencies.
8. `UC-007` **Manage roles and authorize protected actions**. Keep accepted primary Admin assignment evidence. Review assisted activation delegation with UC-005 and deliver typed role-menu rendering with NAV-001. Retain separately gated registry synchronization, retention and production verification.
9. `UC-011` **Maintain suppliers and record purchase orders**. Start the purchase, receipt and stock allocation sequence before expanding seller inventory and production fulfillment.
10. `UC-018` **Create, quote and revise customer order drafts**. Complete authorized order creation once customer maintenance, pricing and allocations are in place.
11. `UC-020` **Review, fulfill and cancel orders**. Reuse primary authorization and fulfillment acceptance. Coordinate remaining loyalty postings once UC-028 is approved.
12. `UC-021` **Create and deliver final invoice documents**. Complete invoice delivery and address the storage and job-provider decisions for PDFs. Plan secure draft links separately under UC-022.

## Dependencies, decisions and blockers

- The functional and Inventory freezes remain active. Audit 387, recovery backup 4021 and 131 restricted grants are accepted on the development line. REL-INTEGRATION-003 awaits changes to both restricted connection URLs. Live verification, Inventory reconciliation and owner UAT remain pending. The local renderer lacks its PDF dependencies. Page-level DOCX inspection remains pending. Offline tooling ran on Node 26.13.1 with the project Node 22 engine warning.
- All later milestones, two unattributed edits and six retained synthetic media assets are preserved outside this isolated branch. Existing live database is unchanged; live application credential readiness requires owner-restored restricted runtime and guarded executor settings. Owner UAT remains deferred.
- The report template's database-freeze wording refers to the historical design phase. DATABASE-CLOSURE-001 is complete and normal primary SQL Server writes were reopened on December 5, 2026. Future physical changes and production deployment retain their separate approval gates.
- Local automated QA-001 verification passed. Manual owner acceptance and separate GitHub delivery approval remain pending.
- SQL Server and Prisma are authoritative for approved development business workflows. Future database changes retain their separate execution gates.
- The owner reported successful EXEC-08 execution, initial Prisma migration reconciliation, final backup verification and administrator password rotation. The isolated deployment and focused guarded workflow acceptance passed. Final UAT and Improvement Session items remain open.
- Primary guarded persistence covers account, customer, invitation and credential changes. Order revisions and history reside in SQL Server. Production SMS, retention and deployment remain separate.
- UC-005 is scoped to minimum account and customer ownership requirements. Full customer administration remains UC-015. Production database execution and live provider verification require separate approval.
- Retained fixtures and synthetic adapters serve development test configurations. Active primary SQL Server mode fails closed. Production verification remains a separate milestone.
- Confirm pricing, tax and rounding for real use, returns and charge treatment, loyalty rules, reliability thresholds, SMS, storage and job providers, and deployment choices under Prompt01 section 8.
- Catalog placeholders cover missing images. Existing local media files were outside the reviewed tracked baseline. Confirm owner provenance and register assets under the media policy before use.
- All five Word copies match the canonical Markdown generator. The owner accepted that page-level visual verification of the current Prompt05 v0.0.16 copy was unavailable because the renderer could not import pdf2image.

- `UC-017` Reliability thresholds require an owner decision under Prompt01 section 8.
- `UC-024` Return treatment and the linked loyalty rules require owner approval.
- `UC-028` Loyalty rules require an owner decision under Prompt01 section 8.
- `UC-032` Owner decision on charges and returns is required before implementing approved reporting rules.
