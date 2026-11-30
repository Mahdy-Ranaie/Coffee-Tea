# Product Flow project status

Generated from [USE-CASE-INDEX.json](USE-CASE-INDEX.json), [PROJECT-INDEX.json](../PROJECT-INDEX.json) and [recorded evidence](PROJECT-STATUS-EVIDENCE.json). Run `npm run docs:status` after updating these inputs.

## Repository snapshot

- Repository `Mahdy-Ranaie/Coffee-Tea`.
- Inspected branch `feature/uc-007-dynamic-rbac` from `develop` at `ff79745fe337ecdec0bfbbdff69c16a718458ae2`. This report includes the current working-tree inventory and documentation.
- Report generation date 2026-11-30.
- Technical index schema 2. Business inventory schema 1.
- Canonical prompt versions `prompt01` v0.0.3, `prompt02` v0.0.1, `prompt03` v0.0.1, `prompt04` v0.0.1, `prompt05` v0.0.4.

## Business implementation

| Total | Implemented | Partial | Planned | In progress | Blocked | Remaining | Complete |
| ----- | ----------- | ------- | ------- | ----------- | ------- | --------- | -------- |
| 33    | 5           | 9       | 15      | 0           | 4       | 28        | 15.2%    |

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

- `UC-005` Register customer accounts and provision staff accounts (`PLANNED`, P1)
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

| Milestone                  | Implemented | Partial | Planned | In progress | Blocked | Current evidence                                                                                                                                                                         |
| -------------------------- | ----------- | ------- | ------- | ----------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 Foundation              | 0           | 0       | 0       | 0           | 0       | Baseline delivered with synthetic data, localized shells, shared grid and confirmation, repository contracts, Docker configuration and CI.                                               |
| 02 Initial UI              | 2           | 0       | 0       | 0           | 0       | Localized area entry, theme controls and core accessible layouts are present. Planned feature screens will extend this shared UI.                                                        |
| 03 Authentication and RBAC | 0           | 2       | 1       | 0           | 0       | Credential sign-in, sessions and dynamic RBAC operate in explicitly enabled loopback development. Production persistence, SMS, durable audit and deployment verification remain pending. |
| 04 Products and media      | 1           | 1       | 3       | 0           | 0       | The synthetic multi-view catalog is available. Product administration, pricing configuration and the media pipeline remain open.                                                         |
| 05 Purchases and inventory | 0           | 0       | 4       | 0           | 0       | The seller order slice consumes synthetic inventory and records FIFO deductions. Purchases, goods receipts, stock transfers and inventory administration remain planned.                 |
| 06 Customers               | 1           | 1       | 1       | 0           | 1       | A read-only profile and seller credit-warning behavior are available with fixtures. Customer management, balances and reliability remain open.                                           |
| 07 Orders                  | 1           | 4       | 2       | 0           | 1       | Seller drafts, recorded acceptance, administrative transitions, FIFO and final invoice JSON are available locally. PDF, secure links, later amendments and returns remain open.          |
| 08 Customer Club           | 0           | 0       | 2       | 0           | 1       | Membership, rewards, point postings and the customer club portal are pending.                                                                                                            |
| 09 Reports and dashboard   | 0           | 1       | 2       | 0           | 1       | The local staff dashboard links order counts to filters. The broader dashboards, reports, expenses and exports remain open.                                                              |
| 10 Hardening               | 0           | 0       | 0       | 0           | 0       | Foundation checks already run in CI. Full application performance, accessibility, security and deployment verification belong to the hardening milestone.                                |

Counts use each workflow's primary milestone. Foundation and hardening also have engineering deliverables that fall outside the business inventory.

## Technical implementation and clean-code verification

The technical index registers 14 entries. Implementation statuses `implemented` 10, `partial` 4.

Clean-code statuses `VERIFIED` 14. The initial review uses standard `0.0.2`. See the [technical index](../PROJECT-INDEX.json) for per-entry evidence.

Open refactors 0.

Resolved refactors 2.

- `REF-001` in `seller-orders`. Share draft limits between the order editor and server validation.
- `REF-002` in `development-workflow`. Clarify deterministic DOCX generation and run Prettier on the generator.

## Persistence and production readiness

Business persistence statuses `NONE` 1, `BROWSER_COOKIES` 1, `DEFERRED` 20, `SYNTHETIC_JSON_AND_BROWSER_COOKIES` 1, `SYNTHETIC_JSON_AND_MEMORY` 2, `SYNTHETIC_JSON` 1, `SYNTHETIC_JSON_SNAPSHOTS` 7.

Business verification evidence `LOCAL_CHECKS_RECORDED` 6, `NO_EVIDENCE` 19, `PARTIAL_EVIDENCE` 8.

The inventory records 0 SQL Server-backed use cases.

The [fake-data inventory](FAKE-DATA-TRACKING.md) tracks synthetic records, adapters and migration drafts. The database freeze applies to all milestones. Production readiness depends on verified authorized persistence and the relevant production checks.

## Recorded quality checks

- **Dependency install**. An isolated npm ci --prefer-offline --no-audit --no-fund installed 466 locked packages with lifecycle scripts.
- **Code quality and build**. Prettier, ESLint with zero warnings, Next route type generation, TypeScript, dependency direction, npm run build and Git diff checks passed.
- **Unit, integration and browser**. 130 Vitest tests and 21 installed Chrome Playwright tests passed. Corrected synchronous order input validation and cross-bundle permission error recognition. The test-owned listeners were stopped after browser assertions completed to finish Windows teardown.
- **Documentation and status**. npm run docs:code:check passed both indexes, source tracking, TypeDoc and four tooling tests. npm run docs:status and npm run docs:check passed report and DOCX synchronization.

## GitHub findings

- UC-006 merged into develop at ff79745. GitHub comparison confirms the verified commit is part of this baseline. [Pull request #6](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/6)
- PR #6 checks passed. UC-007 has local verification evidence and awaits owner-approved GitHub delivery. [UC-006 Foundation quality checks](https://github.com/Mahdy-Ranaie/Coffee-Tea/actions/runs/46381005812)
- The use-case inventory and report workflow merged into develop at c49aa01, before UC-006. [Pull request #5](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/5)
- The earlier PR #5 GitHub Actions run passed for the use-case inventory and report workflow. [Baseline Foundation quality checks](https://github.com/Mahdy-Ranaie/Coffee-Tea/actions/runs/46314278019)

## Changes since the previous report

Previous report UC-006 authentication snapshot recorded in PR #6 (4da4144).

- Completed all 46 approved local UC-007 tasks over the verified UC-006 baseline.
- Added dynamic action authorization, localized access settings, immediate revocation, protected delegation and Super Admin safeguards.
- Recorded the approved authorization policy in Prompt01 v0.0.3, retained the inspected fixture IDs and added SQL Server draft 0010.
- UC-007 remains PARTIAL at the business and technical production level while durable persistence, audit and production verification are pending.

## Recommended implementation sequence

This order is a proposal. The master prompts govern approved requirements. Dependencies in the inventory describe workflow prerequisites. Existing local slices can use synthetic substitutes during the freeze.

1. `UC-005` **Register customer accounts and provision staff accounts**. Next local development use case. Build customer registration and delegated staff provisioning over verified identity, current grants and the last Super Admin invariant. Confirm its separate scope first.
2. `UC-006` **Sign in, recover access and manage an authenticated session**. Approve persistent authentication design and execution, select production SMS and validate trusted key and request-source provisioning before production activation.
3. `UC-007` **Manage roles and authorize protected actions**. Approve the SQL Server authorization design and execution, registry synchronization, audit retention and production verification after live identity is available.
4. `UC-008` **Maintain products, categories, variants and units**. Build catalog management before management of prices, owner media and inventory.
5. `UC-009` **Configure price lists, offers, discounts, taxes and charges**. Confirm real-use pricing and tax policy before production configuration. Reuse the existing seller pricing contracts.
6. `UC-015` **Maintain customer profiles, groups and notes**. Complete registered customer maintenance for the seller order workflow.
7. `UC-011` **Maintain suppliers and record purchase orders**. Start the purchase, receipt and stock allocation sequence before expanding seller inventory and production fulfillment.
8. `UC-018` **Create, quote and revise customer order drafts**. Complete authorized order creation once customer maintenance, pricing and allocations are in place.
9. `UC-020` **Review, fulfill and cancel orders**. Finish authorization and transactional fulfillment alongside UC-028 once allocation and loyalty rules are ready.
10. `UC-021` **Create and deliver final invoice documents**. Complete invoice delivery and address the storage and job-provider decisions for PDFs. Plan secure draft links separately under UC-022.

## Dependencies, decisions and blockers

- SQL Server and Prisma remain the approved future stack. Database creation, connections, schema changes, migration and seed execution require owner approval of design and execution.
- Local credentials, authorization, audit and sessions are process-local. Production requires approved persistent adapters, durable audit and retention, restricted action registry synchronization and verified identity and transaction integrations.
- UC-007 app and browser checks exercise synthetic data, including production denial. Database behaviors, production SMS, multi-process grant consistency and UC-007 GitHub CI await their authorized environments.
- Synthetic workflows use development identities, JSON, in-memory adapters or browser preferences. Production readiness requires approved persistence, live authentication, current authorization and relevant production verification.
- Confirm pricing, tax and rounding for real use, returns and charge treatment, loyalty rules, reliability thresholds, SMS, storage and job providers, and deployment choices under Prompt01 section 8.
- Catalog placeholders cover missing images. Existing local media files were outside the reviewed tracked baseline. Confirm owner provenance and register assets under the media policy before use.

- `UC-017` Reliability thresholds require an owner decision under Prompt01 section 8.
- `UC-024` Return treatment and the linked loyalty rules require owner approval.
- `UC-028` Loyalty rules require an owner decision under Prompt01 section 8.
- `UC-032` Owner decision on charges and returns is required before implementing approved reporting rules.
