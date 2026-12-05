# Product Flow project status

Generated from [USE-CASE-INDEX.json](USE-CASE-INDEX.json), [PROJECT-INDEX.json](../PROJECT-INDEX.json) and [recorded evidence](PROJECT-STATUS-EVIDENCE.json). Run `npm run docs:status` after updating these inputs.

## Repository snapshot

- Repository `Mahdy-Ranaie/Coffee-Tea`.
- Inspected branch `feature/uc-005-account-provisioning` from `develop` at `2aaef0cf7ae03336d01e58b5642e6b4dfe8931a9`. This report includes the current working-tree inventory and documentation.
- Report generation date 2026-12-05.
- Technical index schema 2. Business inventory schema 1.
- Canonical prompt versions `prompt01` v0.0.13, `prompt02` v0.0.1, `prompt03` v0.0.4, `prompt04` v0.0.1, `prompt05` v0.0.16.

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

| Milestone                  | Implemented | Partial | Planned | In progress | Blocked | Current evidence                                                                                                                                                                      |
| -------------------------- | ----------- | ------- | ------- | ----------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 Foundation              | 0           | 0       | 0       | 0           | 0       | Baseline delivered with synthetic data, localized shells, shared grid and confirmation, repository contracts, Docker configuration and CI.                                            |
| 02 Initial UI              | 2           | 0       | 0       | 0           | 0       | Localized area entry, theme controls and core accessible layouts are present. Planned feature screens will extend this shared UI.                                                     |
| 03 Authentication and RBAC | 0           | 3       | 0       | 0           | 0       | Credential sign-in, sessions, dynamic RBAC and verified account onboarding operate locally. Approved SQL Server persistence, SMS delivery and production verification remain pending. |
| 04 Products and media      | 1           | 1       | 3       | 0           | 0       | The synthetic multi-view catalog is available. Product administration, pricing configuration and the media pipeline remain open.                                                      |
| 05 Purchases and inventory | 0           | 0       | 4       | 0           | 0       | The seller order slice consumes synthetic inventory and records FIFO deductions. Purchases, goods receipts, stock transfers and inventory administration remain planned.              |
| 06 Customers               | 1           | 1       | 1       | 0           | 1       | A read-only profile and seller credit-warning behavior are available with fixtures. Customer management, balances and reliability remain open.                                        |
| 07 Orders                  | 1           | 4       | 2       | 0           | 1       | Seller drafts, recorded acceptance, administrative transitions, FIFO and final invoice JSON are available locally. PDF, secure links, later amendments and returns remain open.       |
| 08 Customer Club           | 0           | 0       | 2       | 0           | 1       | Membership, rewards, point postings and the customer club portal are pending.                                                                                                         |
| 09 Reports and dashboard   | 0           | 1       | 2       | 0           | 1       | The local staff dashboard links order counts to filters. The broader dashboards, reports, expenses and exports remain open.                                                           |
| 10 Hardening               | 0           | 0       | 0       | 0           | 0       | Foundation checks already run in CI. Full application performance, accessibility, security and deployment verification belong to the hardening milestone.                             |

Counts use each workflow's primary milestone. Foundation and hardening also have engineering deliverables that fall outside the business inventory.

## Technical implementation and clean-code verification

The technical index registers 15 entries. Implementation statuses `implemented` 10, `partial` 5.

Clean-code statuses `VERIFIED` 15. The initial review uses standard `0.0.2`. See the [technical index](../PROJECT-INDEX.json) for per-entry evidence.

Open refactors 0.

Resolved refactors 2.

- `REF-001` in `seller-orders`. Share draft limits between the order editor and server validation.
- `REF-002` in `development-workflow`. Clarify deterministic DOCX generation and run Prettier on the generator.

## Persistence and production readiness

Business persistence statuses `NONE` 1, `BROWSER_COOKIES` 1, `DEFERRED` 19, `SQL_SERVER` 8, `SYNTHETIC_JSON` 1, `SYNTHETIC_JSON_SNAPSHOTS` 3.

Business verification evidence `LOCAL_CHECKS_RECORDED` 7, `NO_EVIDENCE` 18, `PARTIAL_EVIDENCE` 8.

The inventory records 8 SQL Server-backed use cases.

The [fake-data inventory](FAKE-DATA-TRACKING.md) tracks synthetic records, adapters and migration drafts. The database freeze applies to all milestones. Production readiness depends on verified authorized persistence and the relevant production checks.

## Recorded quality checks

- **ADR-26 connection policy**. Twelve focused tests passed. SQL Server 2022 syntax parsing passed for all nine package SQL files. All 64 in-memory transport cases and all seven frozen and six additive checksums passed. No connection or migration was attempted for this revision.
- **DB-R02 and DB-R03**. Focused offline SQL and package checks, Prisma 7.8.0 schema validation and generated master prompt synchronization passed. All seven frozen and six additive checksums match. The initial 41-table, 72-FK, 413-row migration and all 60 QA-002 scenarios are unchanged.
- **DB-FIX-001**. Reused eight passing focused tests and Prisma 7.8.0 schema validation. Verified all seven file checksums and byte parity for migration SQL, Prisma schema, fixture inputs and all 60 QA-002 scenarios. The owner reported that live migrate status passed the provider check without P3019, connected over TLS, authenticated and found the single unapplied migration 20261201000100_db001_initial.
- **ADR-25**. Reused 11 passing focused Node tests. Both SQL generators and all seven SHA-256 checks passed. Git baseline comparison verified exact guard-only changes in the migration, all five target guards, unchanged physical definitions and fixtures, prior ADR and SYNC-001 records, and all 60 QA-002 scenarios.
- **Master prompts**. The repository generator check passed. ZIP and OOXML validation confirmed the versions and ADR-25 text in both updated DOCX files.
- **Runtime baseline**. Reused the ADR-25 application baseline. Isolated offline npm ci with 481 packages, formatting, ESLint, TypeScript, 168 Vitest tests, QA inventory validation for 120 references, the inward dependency check, the standalone production build, fixture isolation and 30 Chrome Playwright tests passed.
- **DB-R08 consolidated pre-commit**. The production build, TypeScript, repository ESLint, scoped Prettier, project documentation and canonical Word synchronization passed. Offline clean dependency install validated the lockfile with lifecycle scripts skipped. The reopened primary-only loopback catalog returned HTTP 200 after the SQL Server adapter was externalized in Next.js. Reused the primary live workflow, HTTP and browser acceptance, 60 scenario records and 15 approved hashes.
- **DATA-SYNC-001 final acceptance**. Reused 47 focused offline tests, two read-only primary Prisma tests, browser catalog parity, the production build, TypeScript, ESLint and measured PERF-001 results. The owner accepted the completed data reconciliation and the unavailable Prompt05 page-level Word check.

## GitHub findings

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

Previous report DATA-SYNC-001 reconciliation and acceptance verification.

- DATABASE-CLOSURE-001 completed on December 5, 2026. DB-R01 through DB-R08 completed and the owner accepted all 15 DATA-SYNC-001 requirements. All 413 approved seed rows match. The owner accepted the current SQL values for customers 5 and 11 and retained the four historical test orders and dependents. Normal primary SQL Server application writes are authorized. PERF-001 acceptance and measured evidence are preserved. See docs/database/DATA-SYNC-001.md.
- Synchronized to develop at 3a0c71f after PR #17 merged.
- Recorded the verified isolated restore and blocked DB-R04 migration attempt, and prepared the DB-R05 and DB-R06 offline handoffs.
- Updated the ADR-26 and DB-ACCESS-001 owner connection checks, additive checksum manifest, Prompt01 and Prompt05, and the matching Word copies.
- DB-R06 and DB-R07 completed under the focused isolated SQL Server criteria. The owner verified F02 history, all three migration checksums and up-to-date Prisma 7.8.0 status. The owner authorized DB-R08 primary execution. The owner verified the primary recovery checkpoint and separate restore rehearsal. The owner completed primary mapping, ADR-26, synthetic enrollment, F02, migration history and guarded grants. Both restricted primary Prisma connections, primary SQL-only workflow checks and Admin menu UAT passed. The owner verified the final checksummed backup on December 5, 2026. Normal application writes reopened on ProductFlow_Dev. Formal database closure acceptance now includes DATA-SYNC-001. GitHub delivery remains pending.

## Recommended implementation sequence

This order is a proposal. The master prompts govern approved requirements. Dependencies in the inventory describe workflow prerequisites. Existing local slices can use synthetic substitutes during the freeze.

1. `UC-015` **Maintain customer profiles, groups and notes**. Resume local use-case work after the QA-001 verification and delivery gates. Extend the minimum ownership relationship established by UC-005.
2. `UC-005` **Register customer accounts and provision staff accounts**. Approve durable provisioning and credential transactions, the production SMS provider and deployed registration and lifecycle verification.
3. `UC-006` **Sign in, recover access and manage an authenticated session**. Approve persistent authentication design and execution, select production SMS and validate trusted key and request-source provisioning before production activation.
4. `UC-007` **Manage roles and authorize protected actions**. Approve the SQL Server authorization design and execution, registry synchronization, audit retention and production verification after live identity is available.
5. `UC-008` **Maintain products, categories, variants and units**. Build catalog management before management of prices, owner media and inventory.
6. `UC-009` **Configure price lists, offers, discounts, taxes and charges**. Confirm real-use pricing and tax policy before production configuration. Reuse the existing seller pricing contracts.
7. `UC-011` **Maintain suppliers and record purchase orders**. Start the purchase, receipt and stock allocation sequence before expanding seller inventory and production fulfillment.
8. `UC-018` **Create, quote and revise customer order drafts**. Complete authorized order creation once customer maintenance, pricing and allocations are in place.
9. `UC-020` **Review, fulfill and cancel orders**. Finish authorization and transactional fulfillment alongside UC-028 once allocation and loyalty rules are ready.
10. `UC-021` **Create and deliver final invoice documents**. Complete invoice delivery and address the storage and job-provider decisions for PDFs. Plan secure draft links separately under UC-022.

## Dependencies, decisions and blockers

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
