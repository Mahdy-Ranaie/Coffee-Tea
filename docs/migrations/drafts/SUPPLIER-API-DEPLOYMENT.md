# SUPPLIER-API-001 - Supplier master guarded deployment

Status: SUPPLIER-DEP-01 technically closed December 21, 2026 on ProductFlow_Dev under audit 333, verified recovery backup 4008. Owner UAT deferred. See [technical closure](SUPPLIER-DEP-01-TECHNICAL-CLOSURE.md).

## Approved contract and application integration

D01-D02 implement bounded Supplier management list/detail and active reference lookup, independent create and metadata edit. Generated stable SQL INT ID, exact immutable code 1-60, normalized name 1-160, nullable case-preserving contact name up to 100, normalized E.164 phone up to 16, email up to 254 (case-preserving mailbox, lowercase domain), independent nullable Persian and English titles up to 160 under MULTILINGUAL-001. Contact blanks/null clear; omitted optional metadata remains unchanged during edit. Supplier code uniqueness is binary and distinguishes case, accents, and distinct Unicode spelling. Surrounding ECMAScript whitespace is rejected, including SQL Server padded trailing spaces. Management search uses the approved normalized literal matching contract; the returned code is exact and code sorting uses the binary stored column. Supplier detail includes a canonical state token over ID, code, name, contacts, titles and activity. Grid and detail use the Supplier read authority. Lookup returns only active IDs, codes and localized display labels, with no contact-field search or projection.

D03 implements explicit confirmed archive/restore as active-state transitions. Matching current-state repeated archive/restore succeeds with an operation audit/receipt and no additional state mutation. Stale tokens reject as CONFLICT. Metadata corrections preserve current activity, including inactive Suppliers. Archived Suppliers remain readable and are excluded from active lookup. There is no physical removal operation. When authoritative purchase-order persistence is implemented, archival must reject unresolved purchase orders. That subsequent workflow supplies the reference predicate; no speculative tables or predicates are introduced now.

D04-D06 require current staff.enter, common catalog.management.read, catalog.suppliers.read and corresponding independent write action. Initially assign five permissions to Admin role 201, preserve existing Super Admin and other role rules. Contact values are restricted to management read responses and excluded from safe_delta. Create and metadata audit identity and changed-field names, lifecycle audit identity and prior/new active values; all operations retain actor/time and exact bound receipts. Reuse caller-owned serializable guarded transactions and exclusive ProductFlow.Authorization.v1, duplicate-key indexed range and exact identity locks, original receipt reconciliation and verified rejection. Strict 4,096-byte UTF-8 envelope, individually authorized create/edit/archive/restore, immutable route identity and amount-independent reference semantics.

The live UI reuses the existing Supplier grid/form, shared confirmation, separate FA/EN display fields, scoped server-side query/count, detail state before each mutation, lifecycle impact text, targeted Supplier grid/detail/lookup invalidation and draft retention. Explicit fixture mode is preserved. The existing-pattern PRODUCT_FLOW_SUPPLIER_WRITES_ENABLED capability defaults off until deployment technical closure. Supplier titles are physical fields of the new master table and use the request locale independently of legacy catalog title rollout. Navigation exposes Supplier management only under the verified capability and Supplier read authority, or the preexisting explicit preview policy.

## Minimum database package

Add dbo.suppliers only: id INT IDENTITY with PK_suppliers, code NVARCHAR(60) Latin1_General_100_BIN2 and UQ_suppliers_code, name NVARCHAR(160), contact_name NVARCHAR(100) NULL, phone NVARCHAR(16) NULL, email NVARCHAR(254) NULL, title_fa/title_en NVARCHAR(160) NULL, active BIT default 1. Seven trusted field-shape CHECK constraints, IX_suppliers_active_id, no seed rows. SQL guards independently validate lengths, exact whitespace, canonical phone/email syntax, nullable field presence and expected state; the server normalizes name and titles with the existing Unicode helper. The table uses existing Prisma parameterized SQL reader and guarded composition, following the deployed additive-slice approach. The historical canonical Prisma baseline is retained for existing tables; no new model query is required before or after this separately tracked draft.

No inventory or purchase table changes; the subsequent provenance slice adds restrictive nullable supplier_id and nullable batch number under its separate owner approval. Current 24 batches, 72 allocations, zero inventory movements, all prices/conversions and order/invoice snapshots remain intact. No Supplier-Product/Variant junction, new SQL users or roles.

| Operation | Exact endpoint | Action | Permission |
| --- | --- | --- | --- |
| Management list / detail | GET /api/v1/staff/catalog/management/suppliers and /suppliers/[id] | catalog.suppliers.read | READ 1 |
| Active lookup | GET /api/v1/staff/catalog/management/lookups?kind=suppliers | existing shared endpoint plus catalog.suppliers.read | READ 1 |
| Create | POST /api/v1/staff/catalog/management/suppliers | catalog.suppliers.create | CREATE 2 |
| Metadata edit | PATCH /api/v1/staff/catalog/management/suppliers/[id] | catalog.suppliers.update | UPDATE 3 |
| Archive | POST /api/v1/staff/catalog/management/suppliers/[id]/archive | catalog.suppliers.archive | DELETE 4 |
| Restore | POST /api/v1/staff/catalog/management/suppliers/[id]/restore | catalog.suppliers.restore | UPDATE 3 |

The verified existing shared lookups metadata row 12, entry cat-read.lookups.get, remains the shared GET binding. The handler enforces the additional independently approved Supplier read action before repository composition. New records: five permissions, trusted actions and Admin assignments, six separately bound REST endpoints; new procedures GWP-043 CreateSupplier, 044 EditSupplierMetadata, 045 ArchiveSupplier and 046 RestoreSupplier. Grant table-level SELECT only to existing ProductFlow_Runtime, and the four individual EXECUTE grants to existing ProductFlow_GuardedExecutor. Extend CK_guarded_receipt_procedure and existing RecordVerifiedRejection and ReadOperationReceipt original-id maps; GWP-026 remains outside receipt read allowlist. No direct runtime DML or broad grants. Expected POST contains 44 business tables, 74 existing FKs, 63 permissions, 74 actions, 87 role-permissions, 42 endpoints, 47 individual EXECUTE grants and 21 module hashes.

## Exact artifact approval package

| Artifact | SHA-256 |
| --- | --- |
| [SUPPLIER-API-001.sql](SUPPLIER-API-001.sql) | `acb3d4354a3080f0a5922fdaed798f1ace65c42a8e7d633b9e881a78ae93cd23` |
| [SUPPLIER-API-001.manifest.json](SUPPLIER-API-001.manifest.json) | `602c52257a1e7fcf220f75191f49be5f13ef5d1a8da2cce7505ddb85539ce8ae` |
| [SUPPLIER-API-001.owner-verify.sql](SUPPLIER-API-001.owner-verify.sql) | `45d2024ad76ec54e48657f181714937afceae46f2a6ffbaee0cf53fe985ff19c` |

### Mandatory recovery, execution and live verification

1. Obtain exact SUPPLIER-DEP-01 owner approval for the three artifacts and table SELECT plus four individual EXECUTE grants. Verify all 22 predecessor pins and these bytes. Use the existing certificate-validated TCP sa configuration on c23018\MYSQL / ProductFlow_Dev. Verify target, original owner, compatibility 160, zero transactions, security, quiescence, audit 274 and predecessor final backup 4006. Confirm DBCC CHECKDB, fresh full COPY_ONLY CHECKSUM backup after set 4006, actual RESTORE VERIFYONLY WITH CHECKSUM and rollback readiness. Separate destructive restoration authorization remains required.
2. Run exact owner verifier PRE (default) while quiesced. Require all 21 grids, 18 baseline conditions, 17 module hashes, 43 exact EXECUTE grants, zero unexpected/broad/direct grants, six absent new endpoint rows, trusted receipt constraint with zero differences across full SMALLINT domain, all 13 original business digests and absent Supplier audit/table/receipt/grant. Capture actual current PRE baseline.
3. Set the current verified backup ID and owner approval context in the qualifying ordinary SSMS T-SQL session. SQLCMD Mode is unnecessary. The unset example stops.

```sql
USE [ProductFlow_Dev];
DECLARE @verified_backup_set_id int=NULL;
IF @verified_backup_set_id IS NULL THROW 51961,'Supply current verified backup-set ID.',1;
EXEC sys.sp_set_session_context N'SUPPLIER_API_001_approved_manifest',N'602c52257a1e7fcf220f75191f49be5f13ef5d1a8da2cce7505ddb85539ce8ae';
EXEC sys.sp_set_session_context N'SUPPLIER_API_001_verified_backup_set_id',@verified_backup_set_id;
EXEC sys.sp_set_session_context N'SUPPLIER_API_001_backup_verified',1;
EXEC sys.sp_set_session_context N'SUPPLIER_API_001_verification_phase',N'PRE';
```

4. Execute the complete exact approved migration batch once. DDL, grants, registry, receipt extensions and deployment audit are within a caller-owned serializable TRY/CATCH and XACT_ABORT transaction. Reconcile any ambiguous result before further authorized execution. Set SUPPLIER_API_001_verification_phase to POST and run the exact verifier. Require expected physical nine columns, exact PK/UQ/index/field CHECKs, default active, zero incoming/outgoing Supplier FKs, empty Supplier table, one exact SELECT grant and no other Supplier object grants, final registry/counts/hashes above, zero new receipts before tests and applied audit. All 13 original business digests must match PRE. Verify primary integrity.
5. Execute mandatory targeted live verification on disposable marked Supplier records. Verify exact code case/Unicode distinctions, duplicate and trailing whitespace rejection at DB constraint and API boundaries, required/optional normalized fields, title storage and FA/EN/Arabic fallback/search, authorized contact-only list/detail, active minimal lookup, API byte limit, immutable code/ID, stale state, repeated archive/restore with matching state, archived metadata and active eligibility, denied physical deletion. Verify current session/action scope, Admin/Super Admin, denied unrelated actors, effective App SELECT and denied direct Supplier DML and GuardedWriter four exact EXECUTE grants. Test actual concurrent duplicate creation, edits and both lifecycle orders, authorization changes, rollback and lost-ack receipts/audit privacy. Verify browser confirmed CRUD/lifecycle, validation, draft retention and targeted Supplier refresh without document reload. Clean only explicit disposable IDs after checking actual zero incoming reference classes and dependent records; retain audit/receipts. Reconcile all original 13 digests, 24 inventory batches, 72 allocations, 69 prices and 22 nonbase conversions plus order/invoice histories. Final CHECKDB and verified checksummed backup are mandatory. Enable existing-pattern Supplier capability after successful technical closure. Owner UAT remains deferred.

## Actual preparation verification

- 166/166 affected tests in 20 suites PASS, including new Supplier command, API, read projection, guarded receipt and UI tests and existing inventory/Category/Unit/Product/Variant/Price/order/catalog/authorization regressions. TypeScript, scoped ESLint and documentation gates checked. No application live Supplier procedures or browser writes yet.
- SQL Server 2022 ScriptDom parsed eight fragments (outer migration, six nested definitions and verifier). Actual read-only ProductFlow_Dev PRE 21/21 grids PASS including 18 baseline conditions, 17 prior module hashes, 43 exact grants, six absent Supplier endpoints and trusted zero receipt differences. Read-only Supplier registry prerequisites 1/1 PASS, existing shared lookup row 12, READ/CREATE/UPDATE/DELETE type IDs and existing two principal memberships verified.
- Actual transaction-local synthetic SQL: 41 exact field/state/lifecycle predicates, ten binary-uniqueness/constraint cases, five localized/authorized read cases covering 12 executed SQL statements, five existing exclusive lock-contention schedules (-1, both transactions rolled back). First synthetic padded-code probe expected a CHECK error but the duplicate key correctly rejected the padded duplicate first. The corrected probe also tested a distinct padded code and observed CHECK rejection. This was a diagnostic assertion correction; approved draft constraints and SQL artifact bytes were unchanged.
- Exact SQL statement tests verify search, filter, stable order, two statements per list/lookup, one detail, authorized contact projection only for management. Supplier active lookup selects only ID/code/label and excludes contact search. Existing guard composition carries original bound state across rollback/reconciliation; no extra per-row or mutation authorization lookup.
- Final read-only reconciliation 1/1 PASS with all 13 business digest grids equal to Price final recovery, Supplier object/receipts/deployment audit absent and all 22 prior pins matched. Existing inventory counts, prices, conversion factors and stored history preserved. No new database or unapproved migration. Two historical ADR-26 assertion failures remain separately documented. The canonical historical schema baseline remains unchanged; safe fixture probes use table variables and the Prisma SQL boundary.

Redacted evidence: data/local/supplier-api-001-physical-inventory-20261220.json (reused), supplier-api-001-registry-inventory-20261220.json, supplier-pre-20261220.json, supplier-synthetic-sql-initial-20261220.json, supplier-synthetic-sql-20261220.json, supplier-preparation-final-parity-20261220.json. Temporary probes preserved as ignored test-source evidence and removed from the ordinary test inventory.

## Modified paths

- Supplier DTO/validation and existing authorized reader port, SQL reader, authorization actions/read guard, guarded receipt schema and server composition.
- src/application/validation/supplier-management.ts; src/application/dto/supplier-management.ts; src/application/interfaces/catalog-management-reader.ts; src/application/services/authorization-actions.ts and catalog-management-read.ts; src/infrastructure/persistence/repositories/sql-server/catalog-management-reader.ts; src/infrastructure/persistence/guarded-receipt-repository.ts.
- src/server/config/supplier-writes.ts; src/server/composition/catalog-management.ts and guarded-administration.ts; src/server/catalog/management-http.ts and category-http.ts; src/server/authorization/catalog-preview.ts; src/app/api/v1/staff/catalog/management/[view]/[[...selection]]/route.ts; src/app/(staff)/layout.tsx; src/app/(staff)/staff/catalog/layout.tsx and suppliers/page.tsx.
- src/features/catalog/catalog-management-api.ts, catalog-preview-provider.tsx, catalog-preview-forms.tsx, catalog-preview-messages.ts, inventory-preview-forms.tsx and inventory-preview-screens.tsx.
- tests/unit/supplier-management.test.ts, supplier-management-ui.test.ts, unit-management.test.ts and product-variant-management.test.ts.
- Three exact migration artifacts, this runbook, Supplier and inventory use-case records, affected approval/project/use-case/QA and development tracking. Explicit inventory fixture functionality and purchasing/provenance remain separately gated.

Next gate: owner artifact-specific SUPPLIER-DEP-01 approval exclusively on ProductFlow_Dev. HIGH recommended reasoning and HIGH relative resource consumption for deployment and live verification. Owner UAT remains deferred.

## Execution completed December 21, 2026

See [SUPPLIER-DEP-01 technical closure](SUPPLIER-DEP-01-TECHNICAL-CLOSURE.md). Audit 333, PRE/POST 21/21, final recovery 4008 VERIFYONLY PASS and Supplier capability enabled. No further execution authorized.
