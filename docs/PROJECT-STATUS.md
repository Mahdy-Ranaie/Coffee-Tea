# Product Flow project status

Generated from [USE-CASE-INDEX.json](USE-CASE-INDEX.json), [PROJECT-INDEX.json](../PROJECT-INDEX.json) and [recorded evidence](PROJECT-STATUS-EVIDENCE.json). Run `npm run docs:status` after updating these inputs.

## Repository snapshot

- Repository `Mahdy-Ranaie/Coffee-Tea`.
- Inspected branch `feature/uc-006-authentication` from `develop` at `c49aa01cf813249567bfcbce8faa07f110057253`. This report includes the current working-tree inventory and documentation.
- Report generation date 2026-11-30.
- Technical index schema 2. Business inventory schema 1.
- Canonical prompt versions `prompt01` v0.0.2, `prompt02` v0.0.1, `prompt03` v0.0.1, `prompt04` v0.0.1, `prompt05` v0.0.4.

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

| Milestone                  | Implemented | Partial | Planned | In progress | Blocked | Current evidence                                                                                                                                                                |
| -------------------------- | ----------- | ------- | ------- | ----------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 Foundation              | 0           | 0       | 0       | 0           | 0       | Baseline delivered with synthetic data, localized shells, shared grid and confirmation, repository contracts, Docker configuration and CI.                                      |
| 02 Initial UI              | 2           | 0       | 0       | 0           | 0       | Localized area entry, theme controls and core accessible layouts are present. Planned feature screens will extend this shared UI.                                               |
| 03 Authentication and RBAC | 0           | 2       | 1       | 0           | 0       | Credential sign-in, recovery and the session lifecycle run in explicitly enabled loopback development. Production persistence, SMS delivery and dynamic RBAC remain pending.    |
| 04 Products and media      | 1           | 1       | 3       | 0           | 0       | The synthetic multi-view catalog is available. Product administration, pricing configuration and the media pipeline remain open.                                                |
| 05 Purchases and inventory | 0           | 0       | 4       | 0           | 0       | The seller order slice consumes synthetic inventory and records FIFO deductions. Purchases, goods receipts, stock transfers and inventory administration remain planned.        |
| 06 Customers               | 1           | 1       | 1       | 0           | 1       | A read-only profile and seller credit-warning behavior are available with fixtures. Customer management, balances and reliability remain open.                                  |
| 07 Orders                  | 1           | 4       | 2       | 0           | 1       | Seller drafts, recorded acceptance, administrative transitions, FIFO and final invoice JSON are available locally. PDF, secure links, later amendments and returns remain open. |
| 08 Customer Club           | 0           | 0       | 2       | 0           | 1       | Membership, rewards, point postings and the customer club portal are pending.                                                                                                   |
| 09 Reports and dashboard   | 0           | 1       | 2       | 0           | 1       | The local staff dashboard links order counts to filters. The broader dashboards, reports, expenses and exports remain open.                                                     |
| 10 Hardening               | 0           | 0       | 0       | 0           | 0       | Foundation checks already run in CI. Full application performance, accessibility, security and deployment verification belong to the hardening milestone.                       |

Counts use each workflow's primary milestone. Foundation and hardening also have engineering deliverables that fall outside the business inventory.

## Technical implementation and clean-code verification

The technical index registers 13 entries. Implementation statuses `implemented` 10, `partial` 3.

Clean-code statuses `VERIFIED` 13. The initial review uses standard `0.0.2`. See the [technical index](../PROJECT-INDEX.json) for per-entry evidence.

Open refactors 0.

Resolved refactors 2.

- `REF-001` in `seller-orders`. Share draft limits between the order editor and server validation.
- `REF-002` in `development-workflow`. Clarify deterministic DOCX generation and run Prettier on the generator.

## Persistence and production readiness

Business persistence statuses `NONE` 1, `BROWSER_COOKIES` 1, `DEFERRED` 20, `SYNTHETIC_JSON_AND_BROWSER_COOKIES` 1, `SYNTHETIC_JSON` 3, `SYNTHETIC_JSON_SNAPSHOTS` 7.

Business verification evidence `LOCAL_CHECKS_RECORDED` 5, `NO_EVIDENCE` 19, `PARTIAL_EVIDENCE` 9.

The inventory records 0 SQL Server-backed use cases.

The [fake-data inventory](FAKE-DATA-TRACKING.md) tracks synthetic records, adapters and migration drafts. The database freeze applies to all milestones. Production readiness depends on verified authorized persistence and the relevant production checks.

## Recorded quality checks

- **Dependency install**. Isolated npm ci --prefer-offline with the lockfile and install scripts enabled passed (466 packages). Argon2id loaded. Windows cmd.exe treated the ampersand in the checkout path as a shell separator during the initial install, so the clean install used a temporary directory.
- **Code quality and build**. npm run format:check, npm run lint, npm run typecheck, the domain/application dependency-direction check, npm run build and git diff --check passed.
- **Unit, integration and browser**. npm test passed 119 tests. npm run test:e2e -- --workers=1 --timeout=120000 passed all 19 tests in installed Chrome. The first run exposed Chromium clock-skew adjustment of displayed cookie expiries. The passing run compared the server Expires headers, and its local test servers were stopped to finish teardown.
- **Documentation and status**. npm run docs:code:check passed TypeDoc, source and index references and four tooling tests. npm run docs:status and npm run docs:check passed. Prompt01 DOCX was regenerated and validated.

## GitHub findings

- The use-case inventory and report workflow merged into develop at the inspected commit. [Pull request #5](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/5)
- The PR #5 GitHub Actions run passed. UC-006 current-branch evidence is recorded separately. [Baseline Foundation quality checks](https://github.com/Mahdy-Ranaie/Coffee-Tea/actions/runs/46314278019)

## Changes since the previous report

Previous report PR #5 status snapshot at feature/use-case-inventory (538505b).

- Added the UC-006 development credential, recovery and session lifecycle over replaceable synthetic adapters.
- Recorded the approved security settings in Prompt01 v0.0.2 and linked the comment-only SQL Server migration draft.
- UC-006 remains PARTIAL while production persistence and SMS are pending.

## Recommended implementation sequence

This order is a proposal. The master prompts govern approved requirements. Dependencies in the inventory describe workflow prerequisites. Existing local slices can use synthetic substitutes during the freeze.

1. `UC-006` **Sign in, recover access and manage an authenticated session**. Approve persistent authentication design and execution, select production SMS and validate trusted key and request-source provisioning before production activation.
2. `UC-007` **Manage roles and authorize protected actions**. Next development use case. Use the verified identity boundary for dynamic action grants and audited role management, subject to its approved scope.
3. `UC-005` **Register customer accounts and provision staff accounts**. Use the classification, session and authorization groundwork for customer registration and authorized staff provisioning.
4. `UC-008` **Maintain products, categories, variants and units**. Build catalog management before management of prices, owner media and inventory.
5. `UC-009` **Configure price lists, offers, discounts, taxes and charges**. Confirm real-use pricing and tax policy before production configuration. Reuse the existing seller pricing contracts.
6. `UC-015` **Maintain customer profiles, groups and notes**. Complete registered customer maintenance for the seller order workflow.
7. `UC-011` **Maintain suppliers and record purchase orders**. Start the purchase, receipt and stock allocation sequence before expanding seller inventory and production fulfillment.
8. `UC-018` **Create, quote and revise customer order drafts**. Complete authorized order creation once customer maintenance, pricing and allocations are in place.
9. `UC-020` **Review, fulfill and cancel orders**. Finish authorization and transactional fulfillment alongside UC-028 once allocation and loyalty rules are ready.
10. `UC-021` **Create and deliver final invoice documents**. Complete invoice delivery and address the storage and job-provider decisions for PDFs. Plan secure draft links separately under UC-022.

## Dependencies, decisions and blockers

- SQL Server and Prisma remain the approved future stack. Database creation, connections, schema changes, migration and seed execution require owner approval of design and execution.
- Local credentials, grants, rate limits and session records are single-process. The synthetic SMS mailbox is private local storage. Production authentication remains closed until adapters and infrastructure are approved.
- Synthetic workflows use development identities, JSON, in-memory adapters or browser preferences. Production readiness requires approved persistence, live authentication, current authorization and relevant production verification.
- Confirm pricing, tax and rounding for real use, returns and charge treatment, loyalty rules, reliability thresholds, SMS, storage and job providers, and deployment choices under Prompt01 section 8.
- Catalog placeholders cover missing images. Existing local media files were outside the reviewed tracked baseline. Confirm owner provenance and register assets under the media policy before use.

- `UC-017` Reliability thresholds require an owner decision under Prompt01 section 8.
- `UC-024` Return treatment and the linked loyalty rules require owner approval.
- `UC-028` Loyalty rules require an owner decision under Prompt01 section 8.
- `UC-032` Owner decision on charges and returns is required before implementing approved reporting rules.
