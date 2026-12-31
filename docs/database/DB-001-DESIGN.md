# DB-001 approved architecture and physical review

The [final physical specification](DB-001-FINAL-PHYSICAL-SPEC.md) governs physical constraints, collation, enforcement and rollout. Historical ADR counts and draft wording describe prior checkpoints.

The owner approved ADR-01 through ADR-21 for design and defect analysis. Physical schema and execution approvals are pending separately.

| ADR   | Approved decision                                                                                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01–03 | Dedicated SQL Server development database, proposed name ProductFlow_Dev. Prisma adapters and transaction-scoped Unit of Work. Preserve stable IDs and relationships.                                         |
| 04–06 | Separate menus and role_menus. Combine assignment, compatible area and trusted action decision. Reuse existing English, Persian and Arabic localization.                                                      |
| 07–09 | Shared authenticated My Profile. Searchable assignment selectors. Globally unique normalized role names.                                                                                                      |
| 10–13 | Source-controlled informational entry-point metadata. Default role-menu matrix limited to implemented and authorized destinations. QA-002 with 60 scenarios. Separate physical schema and execution approval. |

## Defect analysis

- **BUG-001.** Fixture user 4 links to customer 1 (C-1001). The inspected order generation r-0000000013 shows PF-000004 for customer 1 in PENDING with no invoice. The former dashboard policy excluded that status and returns at most ten owned eligible orders. The customer dashboard and seller order composition use the same order store configuration. Verify the acceptance session used this generation before attributing any other missing order to this rule. ADR-20 exposes accepted current-revision PENDING orders, preserves visibility after cancellation if previously exposed, and keeps drafts private. Review `src/infrastructure/persistence/repositories/json/customer-dashboard-repository.ts`, `src/server/composition/orders.ts` and `src/server/config/order-data.ts`.
- **BUG-002.** The current staff layout deliberately renders localized **My Orders** for `order.list`, which maps to staff permission `orders.viewOwn`. Its target is `/staff/orders`; the staff dashboard also uses that copy. The default Admin grant set lacks `orders.viewOwn`, while the synthetic Development Admin is a protected Super Admin and can receive that action through current authorization. This confirms a staff label that can appear in the Admin session. The acceptance URL and current grants are needed to confirm that the reported session used this link. If the reported URL is in the customer area, capture it separately. Rename staff-facing copy to disambiguate, keep real customer destinations out of staff navigation, and test regular Admin, protected Super Admin, Seller, Customer and a delegated multi-role identity. See `src/app/(staff)/layout.tsx`, `src/app/(staff)/staff/dashboard/page.tsx` and `src/application/services/authorization-actions.ts`.

## Physical design DB-01 through DB-12

[Entity and fixture inventory](ENTITY-INVENTORY.json) covers DB-01–03 and references the existing technical inventory. [Prisma model draft](schema.prisma) specifies DB-04–08, including keys, types, field nullability and regular indexes. [Descriptive constraints draft](../migrations/drafts/0012_db001_constraints_and_navigation_draft.sql) supplements Prisma with SQL Server constraints and collation. Model provider is sqlserver. Pinned CLI and adapter validation remain prerequisites. Keep unimplemented modules outside this schema.

Use Unicode text and UTC DATETIME2. Contract input lengths include normalized mobile 16, account name and role label 100, role code 60, permission code 100, description 400, unit ID 24, draft notes 1000 and transition/acceptance notes 500. The normalized label allows expansion and must be validated before persistence. SQL INT identities cover current fixture IDs; existing validators accepting up to 15–16 digits require explicit SQL INT range validation at the persistence boundary. Use whole IRR BIGINT and exact DECIMAL(19,6) quantity at persistence boundaries; retain scaled integer arithmetic and serialize decimal strings. Quantity input is seven integral and three fractional digits and a draft can contain 40 lines. Validate aggregate and per-line BIGINT/decimal bounds including unit factors and taxes before writing. Audit and immutable snapshots use validated versioned Unicode text; project money and join/filter keys into typed columns. Pricing policy preserves existing basis-point and combination rules.

**DB-09 transactions.** Use one Prisma interactive transaction client per write workflow. Apply serializable isolation or conditional version updates for contested rows, stable lock ordering and bounded retries of recognized retryable conflicts. Confirm adapter error classification and locking behavior on the isolated approved instance. Couple registration/activation with identity, proof consumption and audit. Couple reset/deactivation with session and proof revocation. Serialize refresh consumption and commit replay revocation. Serialize protected Super Admin mutations. Deduct allocation FIFO and write movements, final invoice, status and audit atomically. Put external effects after commit. Use restricted database identities and redact secrets from diagnostics.

**DB-10–12.** Follow the [migration and recovery plan](DB-001-MIGRATION-PLAN.md), including draft reconciliation, import verification, backup restore, and configuration prerequisites. Use [QA-002](QA-002-SQL-SERVER.md) after execution authorization. Keep SQL Server evidence explicitly pending.

## Navigation, profiles and assignments

Follow the [default role-menu matrix](ROLE-MENU-MATRIX.md). Use a separate source-synchronized action_endpoints relationship because an action can have several route or method entry points, and page/server-action entries need a kind and nullable HTTP method. Store a stable source entry key and route template for inspection. Menu route keys resolve to checked-in destinations. Editable menu metadata cannot authorize requests.

NAV-REFACTOR-001 supersedes the direct Menu–AccountType relationship for the future NAV cutover. Resolve menu visibility through active compatible roles while retaining `Menu.area` and independent trusted-action checks. The current physical baseline and ACC-first package retain the column until the approved additive removal. [Role-only rollout](ADR-24-TYPE-CLASSIFICATION.md#nav-refactor-001-impact-assessment)

My Profile derives the subject from the verified active identity. Return read-only name, own verified mobile and classification, then a separate read-only customer projection keyed by the verified customer association where applicable. Profile edits, contact changes, privacy preferences and broader customer details require separate approval.

PROFILE-001 exposes the shared read-only page at `/account/profile`. The owner approved customer name and customer code for the linked customer section. [Implementation and UAT](../use-cases/UC-025-own-profile.md)

Use server-paged, allowlisted user-role, role-permission and role-menu selectors. Show name, stable code and ID. Search normalized name prefix and exact code/ID; sort stably by normalized name then ID and cap page size. Accounts without a stable public code show name and ID. Persist IDs and recheck active compatibility and delegation in the mutation. Existing role fixtures use Admin, Seller, Customer and Accountant codes, and the loader initially copies code into label. Keep code immutable; derive a separate normalized label with NFKC, whitespace trim/collapse and locale-independent case folding. Reserve normalized names across inactive records. Preflight collisions and verify Turkish, Persian and Arabic normalization cases before enforcement.

## Physical approval questions

Verify the pinned SQL Server and Prisma adapter, SQL INT range handling, normalization and collation, snapshot retention, and clean fixture import against the final physical specification. Approve physical schema before authorizing any database execution.

## ADR-14?21 physical validation checkpoint

- The original checkpoint targeted SQL Server 2022 Developer. [ADR-25](ADR-25-DEVELOPMENT-SQL-SERVER-EDITIONS.md) now permits Developer and Enterprise and confirms Enterprise on `c23018\MYSQL` with a new `ProductFlow_Dev` database. Design toolchain pins Prisma CLI, Client and adapter-mssql to 7.8.0, mssql to 12.2.0, and the existing Node.js 22.15.0. These are design pins and add no runtime dependencies. The CLI validated the 39-model schema without SQL Server. Adapter transaction behavior remains pending.
- Use integer surrogate keys for order, session and challenge while preserving their opaque business identifiers as unique external IDs. Hash-backed entities use integer identity and unique binary hashes. Compound keys remain on identifying dependent rows and link rows. Financial amounts stay BIGINT integer IRR. DECIMAL(19,6) stores quantities with headroom; enforce the existing three-decimal input and milli-unit arithmetic contract. Existing rates use exact basis points or snapshot decimal strings. DECIMAL(19,8) is reserved for a future typed rate that needs that scale.
- The four fixture role labels normalize to distinct keys with NFKC, trimmed and collapsed whitespace, and case folding. Retain the original Unicode label and existing code. A pinned normalization implementation and SQL collation behavior require physical acceptance. Persist snapshots as versioned Unicode document text, prevent rewriting accepted/final records and retain development history indefinitely.
- The checksum manifest selects only the 232 clean fixture records. Preserve all 13 observed runtime generations in place, excluded from import. Their local checksum inventory is under ignored .cache. The latest inspected snapshot contains PF-000004, customer 1, PENDING, with a matching acceptance at its current revision.
- Staff uses Manage Orders for any-order authority and My Sales for own-order authority; customer dashboard uses My Orders. No Sales Records destination exists for Accountant in the current implementation. Keep it planned and subject to separate current authorization.

## Focused verification evidence

DB-HIER-001 supersedes the adjacency-only category proposal. Categories use stable integer IDs, immutable unique business codes, a restrictive parent FK and a native hierarchyid path. ADR-23 moves the product FK to the category integer primary key while preserving business codes at repository boundaries. The [hierarchy design](DB-HIER-001-DESIGN.md) defines the write boundary, validation and index strategy.

Eight order-workflow integration tests passed. A read-only probe against the archived generation returned PF-000004 for customer 1 and excluded it from customer 2. A Playwright test passed across Admin, Super Admin, Seller, Accountant and Customer, checking the permission-gated staff links and customer heading.

## ADR-23 integer relational keys

All 39 models use single INT IDENTITY primary keys and all 69 foreign keys target those keys. Add integer IDs to TrustedAction, Unit, PriceList, Credential, Invitation, VariantUnit, ProductPrice, OrderRevision, OrderItem and Acceptance. Existing unique business and revision keys remain available for lookup. Resolve optional invitations and exact order revisions before writing dependent rows. Invoice retains order and revision IDs to enforce one invoice per order and kind; validate their agreement within the same transaction. Action code text retained in audit rows is historical data. Native hierarchyid remains unchanged. See [draft 0014](../migrations/drafts/0014_integer_relational_keys_draft.sql).

## ADR-24 classifications

[TYPE-01?10](ADR-24-TYPE-CLASSIFICATION.md) adds two protected reference models and two required INT FKs. The current draft has 41 models and 71 FKs.

## DB-PRICE-001 scoped prices

The current draft has 41 models and 72 INT FKs. ProductPrice uses nullable list and customer references with an exclusive scope check and separate filtered unique indexes in descriptive draft 0016. The customer-specific fixture price uses customer ID 1. Preserve fixed-price precedence and list fallback. UC-009 UI and SQL Server verification are deferred under SYNC-001.
