# CAT-READ-001 — SQL Server catalog management reads

> **DB-SIMPLIFY-002:** Prior isolated and restore-rehearsal execution records and pinned artifacts are historical evidence. Active development migration preflight, execution, reconciliation and verification use ProductFlow_Dev alone with the [current recovery and approval safeguards](../master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy).

The application read slice is implemented for UC-008 and UC-009. It uses the approved primary development target and existing Prisma pool. The parallel fixture preview remains an explicit development mode with its existing eligibility rules. Live pages load no fixture adapter, use independent cache keys, expose read-only UI and reject access to preview editors and fixture-only routes. Missing registry entries or SQL errors do not switch a live request to fixture data. The Gallery, suppliers and stock preview retain their existing scope. [Integration assessment](CATALOG-INVENTORY-INTEGRATION-ASSESSMENT.md)

## Routes and authorization

All endpoints are GET under `/api/v1/staff/catalog/management`. Each requires the current authenticated staff identity, `staff.enter` and an active `catalog.management.read` trusted action with its matching permission. A price request additionally requires one or both scoped price actions below. The same service guard runs for lists and individual price records. A record outside the authorized price scope is indistinguishable from a missing record.

| Route                                                                | Contract                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/categories`, `/products`, `/variants`, `/units`, `/prices`         | Validated search, bounded page and page size, allowlisted sort and filters, projected rows and matching count. Categories retain root/parent filters, Products support direct and descendant categories, Variants filter by product and base unit, Units filter by precision, and Prices filter by variant and permitted scope. |
| `/{view}/{id}`                                                       | Allowlisted detail by positive SQL INT. Product detail includes its description. Variant detail adds selling units and exact conversion factors.                                                                                                                                                                                |
| `/lookups?kind=categories` (also `products`, `variants` and `units`) | Bounded selectors with stable IDs. Category rows include the localized breadcrumb. Unused write-only lookups remain in the explicit preview.                                                                                                                                                                                    |

Database-side filtering and counts share predicates. The page selects only each view's allowlisted attributes and sorts using the native price value and a stable ID tie-breaker. SQL parameters carry all search and filter values. Schema-gated title reads reuse the existing title fallback, collation allowlist and Yeh/Kaf search logic. With the title flag off, SQL omits physical title columns entirely. Public, seller and order catalog contracts are independent of these routes.

## CAT-READ-DEP-01 approval and package

On December 15, 2026 the owner approved preparation of the three exact permission/action pairs and the five RolePermission links shown below. On December 18, 2026 the owner approved execution of the pinned SQL batch, subject to mandatory recovery and execution gates, including the supplemental Accountant behavior and independent RoleMenu visibility. The earlier read-only primary probe found all six candidate registry records absent and no overlapping endpoint key or route. Absent mappings continue to deny the new actions, including for Super Admin.

| Permission and trusted action code | Projected permission / action IDs | Approved RolePermission role IDs |
| ---------------------------------- | --------------------------------- | -------------------------------- |
| `catalog.management.read`          | 41 / 52                           | Admin 201                        |
| `catalog.prices.list.read`         | 42 / 53                           | Admin 201, Accountant 204        |
| `catalog.prices.customer.read`     | 43 / 54                           | Admin 201, Accountant 204        |

All rows use active `READ` permission type **1** and active system `STAFF` classification **101**. The protected `SuperAdminNavigation` role is **208**. Account classification, role IDs and the present identity values were resolved on `c23018\MYSQL` / `ProductFlow_Dev`. New identities are forecasts from the observed sequences. Capture actual IDs by stable code or by INSERT output at execution. Do not assign IDs manually or reseed a sequence.

The [pinned registry manifest](../migrations/drafts/CAT-READ-DEP-01.registry.json) has SHA-256 `426125405ee2f198af066adc8033468a716cd1dac6c7317aba2721a439d3ce11`. It expands to **3 permissions, 3 trusted actions, 5 active RolePermission rows, 11 REST GET metadata bindings and 1 authorization audit event**. The proposed endpoint rows cover a list and a detail pattern for each grid, and the shared lookups route. Each binds the single common action required by the current handler. The price routes also enforce the two scope actions in application code. Each canonical method/path tuple has one metadata row, with the list/customer distinction enforced in the handler for the shared price URLs. The 11 endpoint bindings and audit event are included for exact execution package review.

### Accountant access and independent navigation

The current guard requires `catalog.management.read` for the shared layout, lookups, and price reads. Admin receives all three actions. An Accountant-only session receives both scoped price actions and still cannot open Product Prices or its API. An account with a separate approved role supplying the base action can use the price grants. Keep the approved five-link matrix. If standalone Accountant access is intended, approve a narrow application change for price list/detail, the price screen entry and its variant selector. Keep general catalog reads gated by the base action. Reconcile and re-pin the price endpoint metadata against the resulting guard before execution.

The primary currently has **14 menus and 26 active RoleMenu links**, with **zero Catalog Management rows**. Role 208 has two active memberships, eleven active RoleMenu links and zero RolePermission rows. This package inserts no menus, RoleMenu rows, role memberships or protected-role permissions. Verified flagged Super Admin staff retain their existing ability to use active registered actions through the current authorization service. Sidebar visibility still requires a separately approved source navigation binding, persisted menu entries and explicit RoleMenu links. The protected role's links require the existing owner-managed workflow. Direct URL acceptance and the explicit development fixture preview are independent of these sidebar changes.

### Deployment prerequisites

The [owner SQLCMD batch](../migrations/drafts/CAT-READ-DEP-01.registry.sql) is prepared for separate execution approval. Its SHA-256 is `298190e6762542cac696f7837bfcb65840f45c954b9c1788fea34c603a153645`. It embeds the reviewed manifest and accepts the current supplemental Accountant behavior only. The batch validates the target, owner, transport, recovery history, starting registry and protected navigation, then applies or reconciles the exact set.

1. **Approve execution of the exact payload.** Resolve the Accountant behavior above before claiming the grants deliver standalone price access. Review the endpoint metadata and audit scope. The manifest contains the three stored Prisma checksums and six prerequisite draft checksums. The stored rows are completed with no rollbacks and matched the local migration bytes. All six local draft hashes matched prior records. The read-only primary probe retained 42 application tables and 72 foreign keys at compatibility 160, and confirmed the authorization lock, filtered active assignment uniqueness, the protected menu trigger and both 0028 procedures.
2. **Reconfirm owner and recovery gates.** Use the exact primary instance and database, approved direct-owner transport, sysadmin authority and zero open transactions. Preserve certificate validation for TCP. Quiesce application and administrative writes. Verify all hashes, stable role and type IDs, effective existing staff entry and absence of conflicting registry entries or canonical endpoint tuples. Create a fresh checksummed backup, verify it, and perform a separate restore rehearsal with unique physical paths and integrity verification. Preserve prior recovery artifacts.
3. **Apply atomically after authorization.** Use a caller-owned serializable transaction, abort-on-error, and the existing exclusive authorization lock. Insert by the manifest's stable codes. Attribute the execution to the verified original SQL login in the single redacted `authorization_audit` event. Verify exact insert sets and protected registry invariants before commit. A matching completed package needs only reconciliation, while a partial set, drift or conflict requires a stop. Leave schema, prior permission history, database grants, procedures, protected role and menus, and Prisma migration history intact.
4. **Verify before live acceptance.** Set fixture mode off for the authorized live application check. Compare actual IDs, the approved role/action matrix, existing public/order access and preserved navigation and Super Admin behavior. Verify the approved Accountant behavior and no business-data writes. Retain the final verified backup required by the primary gate. Roll back an open transaction on failure. Assess committed state under the approved recovery plan and obtain separate approval for destructive restoration.

### Owner execution after approval

Execution of the original batch stopped on December 18, 2026. The command below is retained as the reviewed original sequence. See the [execution checkpoint](#december-18-2026-execution-checkpoint) before resuming.

Verify the SQL and manifest file hashes and all nine prerequisite hashes from the manifest. Record the fresh checksummed copy-only backup, `RESTORE VERIFYONLY WITH CHECKSUM`, the distinct rehearsal database and physical files, and passing `DBCC CHECKDB`. Keep application and administrative writes quiesced. In the approved direct-owner SSMS session on `ProductFlow_Dev`, enable SQLCMD mode and replace the rehearsal name below with the verified database name.

```sql
EXEC sys.sp_set_session_context N'CAT_READ_DEP_01_approved_manifest',
    N'426125405ee2f198af066adc8033468a716cd1dac6c7317aba2721a439d3ce11';
EXEC sys.sp_set_session_context N'CAT_READ_DEP_01_accountant_scope', N'SUPPLEMENTAL';
EXEC sys.sp_set_session_context N'CAT_READ_DEP_01_verified_rehearsal', N'REPLACE_WITH_VERIFIED_REHEARSAL';
GO
:r "D:\Develop\Coffee&Tea\Develop\Coffee-Tea\docs\migrations\drafts\CAT-READ-DEP-01.registry.sql"
```

Capture the `applied` or `verified_existing` outcome, audit ID and actual inserted IDs. An exact completed package returns `verified_existing` without reinserting rows or recording another audit event. Any partial set, endpoint conflict or audit mismatch stops the batch. Verify the effective Admin and flagged Super Admin access and the Accountant-only denial under the approved supplemental scope. Preserve the existing CAT-READ-UAT results until the owner runs the checks.

Offline verification matched the embedded manifest to the pinned JSON and checked the exact write targets, transaction boundaries and rollback path. SQL Server 2022 ScriptDom parsed the final SQLCMD batch after removing its checked directive. The batch has not run against SQL Server. Existing application and primary-read evidence was reused.

**Next delivery:** CATEGORY-API-001 starts after separately approved execution and verification. Reuse the existing Category DTOs, create/edit/move validation, authorized read repository and data-grid UI. Review independent write authority and the atomic subtree-move contract before enabling mutations. Any registry, procedure or physical database change the category write slice needs requires separate approval. [Consolidated integration assessment](CATALOG-INVENTORY-INTEGRATION-ASSESSMENT.md)

### December 18, 2026 execution checkpoint

The owner approved execution of SQL SHA-256 `298190e6762542cac696f7837bfcb65840f45c954b9c1788fea34c603a153645` and confirmed supplemental Accountant access. All eleven local artifact checksums matched, including the manifest and nine prerequisites. The sandboxed SQLCMD connection encountered a Windows TLS provider error. The previously approved outside-sandbox owner method then established certificate-validated TCP to the exact primary, SQL Server 2022 and approved edition, with direct `sa` sysadmin identity.

The combined owner preflight failed. A diagnostic isolated the transaction-state condition. A standalone scalar query returned `@@TRANCOUNT = 0` and `XACT_STATE() = 0`, and the standalone transaction guard passed. The combined condition failed in the same session and the subsequent scalar check again returned zero for both values. Running the exact approved batch's read-only owner-gate prefix with the approved context reproduced error **51900**. Deployment stopped before recovery creation or registry writes.

The [proposed owner-gate successor](../migrations/drafts/CAT-READ-DEP-01.registry-owner-gate-fix.sql) separates the existing transaction predicate from the statement that reads catalog metadata. The corrected read-only prefix returned `0 0` and passed the remaining owner gates. The successor SHA-256 is `f317384ae00bdcdc1f3322e68f7e8effda7bf725d09f1d09423c7b12549cbb2b`. SQL Server 2022 ScriptDom parsed the successor, and an exact byte comparison confirmed that the gate separation is the sole change to the pinned original. The original approval and manifest remain valid for their recorded hashes.

**Checkpoint outcome:** The original artifact was blocked pending approval of the corrected executable. Recovery, registry deployment and authenticated management reads were pending.

### CAT-READ-DEP-02 approval

On December 18, 2026 the owner approved the successor SHA-256 `f317384ae00bdcdc1f3322e68f7e8effda7bf725d09f1d09423c7b12549cbb2b` and superseded execution authorization for the original SQL bytes. The approved grant matrix and supplemental Accountant guard are the established execution scope.

- **Recovery passed.** Rechecked all eleven local hashes and the live registry and three completed migration rows. Certificate-validated direct owner recovery created `C:\Program Files\Microsoft SQL Server\MSSQL16.MYSQL\MSSQL\Backup\ProductFlow_Dev_CATREAD02_6de172874f7144169a9bfa6bb9b34ebc.bak` with COPY_ONLY and CHECKSUM. VERIFYONLY, the separate `ProductFlow_Dev_CATREAD02_6de172874f7144169a9bfa6bb9b34ebc` restore, distinct physical paths, CHECKDB and bidirectional comparison of all 43 tables passed.
- **Registry deployment passed.** The exact approved successor returned `applied` and audit ID **99**. Actual permission/action IDs are 41/52 for management, 42/53 for customer prices and 43/54 for list prices. The five active assignments have IDs 64–68 and the eleven endpoints have IDs 10–20. Identity allocation used the database's native sequences.
- **Post-commit verification passed.** Counts are 43 permissions, 54 trusted actions, 67 RolePermission rows and 20 endpoints. All preexisting rows across 43 tables matched the verified recovery copy after excluding only the approved inserts. The 14 menus, 26 active RoleMenu links and zero permissions on protected role 208 matched the baseline.
- **Authenticated verification passed.** The temporary loopback Webpack review listener used primary SQL Server mode with fixture preview disabled. Existing synthetic Admin 1002 signed in and received all five grid and detail responses, four selector pages and HTTP 200 on all five read-only management pages. Grid totals were 5 categories, 5 products, 12 variants, 4 units and 69 prices. The list price scope had 68 records and the fixed-customer scope had 1, with exact amount strings and numeric ordering. Flagged Super Admin 1001 received management and fixed price access. Accountant-only 6 received HTTP 403 for categories and both price scopes under the approved supplemental policy. Seller-only 2 received HTTP 403 for categories and prices. Anonymous category access returned HTTP 401. The existing Admin order read and public catalog returned HTTP 200. All four synthetic sessions signed out successfully and the temporary listener stopped.
- **Final backup passed.** After the authenticated reads, bidirectional comparison of 24 business, navigation and migration tables matched the recovery baseline. The final checksummed copy-only backup at `C:\Program Files\Microsoft SQL Server\MSSQL16.MYSQL\MSSQL\Backup\ProductFlow_Dev_CATREAD02_Final_0DDD3A7DBE2D4EC1ACBBF7CA35104C7D.bak` passed VERIFYONLY WITH CHECKSUM and primary backup history reconciliation. Normal application writes and the separate owner UAT gates retain their approved status.

**Execution status:** COMPLETED and VERIFIED. The owner closed technical deployment with audit ID 99 and deferred manual UAT. The recorded individual acceptance results remain in force. CATEGORY-API-001 preparation is ready for owner review. [Category write preparation](CATEGORY-API-001.md)

## Verification

The 23 focused offline tests passed. They exercised all five SQL query plans, bound search, legacy and title-enabled SQL projections, price scope restrictions, invalid request handling, the cancelable API adapter and the existing catalog fixture workflows. A read-only primary SQL smoke check passed for all five grids, including both price scopes, category and lookup queries, descendant filtering and product/variant details. A separate read-only registry check confirmed the six missing records. The smoke checks used the configured primary connection and made no changes.

Route generation, TypeScript, scoped ESLint, formatting and project and QA reference checks passed in the prior implementation. TypeDoc still reported the unrelated existing `CustomerStatus.fromId` warning. The earlier fixture Playwright runner stalled before reporting any scenario results. The December 18 live HTTP and application page verification above is complete and owner manual acceptance remains pending.

1. **CAT-READ-UAT-01 — NOT RUN.** On an authorized staff session, open `/staff/catalog/categories`, `/staff/catalog/products`, `/staff/catalog/variants` and `/staff/catalog/units`. Expect current SQL records, stable contextual IDs and read-only actions. A seller with catalog selection access alone cannot open the management routes.
2. **CAT-READ-UAT-02 — NOT RUN.** Use search, sorting, filters and later pages. Verify root, direct and descendant results, stable IDs on tied sorts, accurate totals and the product and variant detail projections.
3. **CAT-READ-UAT-03 — BLOCKED.** Open `/staff/catalog/prices` with list-only, fixed-customer-only and both-scope accounts. Expect only the permitted rows and matching counts, exact amounts with numeric sorting, and denial for a direct request selecting the excluded scope.
4. **CAT-READ-UAT-04 — NOT RUN.** Reload the live views and verify that no preview write controls appear. Open a preview edit URL and confirm denial. Confirm existing public catalog and order routes continue to use their existing data and authorization.

Owner acceptance is deferred. The approved matrix includes both price scopes for each price recipient role, plus the required general access action for Admin. CAT-READ-UAT-03 remains blocked for separate single-scope account checks. Existing focused tests verify single-scope behavior. The owner can exercise the approved both-scope and Accountant-only outcomes without altering role assignments.

## Subsequent write-slice integration

The Product and Variant detail projections now include canonical stored-state SHA-256 tokens for their approved metadata operations. Variant detail returns the selling-unit labels and canonical conversion set in one SQL statement. The existing bounded page/count and authorization contracts remain in place. See [PRODUCT-API-001](PRODUCT-API-001.md) and [VARIANT-API-001](VARIANT-API-001.md) for separate execution gates and new verification evidence. Historical CAT-READ technical and owner UAT outcomes are retained.

## Price write preparation (December 20, 2026)

PRICE-API-D01-D06 are owner approved. The scoped Price detail now includes a canonical state token while preserving exact string amounts. Price list and customer selectors use bounded server queries and matching scope authorization. The three independently authorized guarded routes and confirmation UI are implemented and gated pending PRICE-DEP-01. See [Price API](PRICE-API-001.md) and its [deployment package](../migrations/drafts/PRICE-API-DEPLOYMENT.md).

## Price technical closure and next Supplier design (December 20, 2026)

PRICE-DEP-01 technically closed under audit 274 with 4005/4006 verified backups, 147 postdeployment regression tests, 43 reconciled receipts, exact scope and amount handling and 13 original business digests preserved. See [Price technical closure](../migrations/drafts/PRICE-DEP-01-TECHNICAL-CLOSURE.md). Supplier master design owner review follows in [SUPPLIER-API-001](SUPPLIER-API-001.md); purchasing, inventory postings and lifecycle remain separately gated. Owner UAT deferred.
