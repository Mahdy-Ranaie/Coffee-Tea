# Product and Variant metadata deployment - sequential owner runbook

Status: PRODUCT-DEP-01 technically closed on December 19, 2026 (audit 191, backup 3009 PRE and 3010 final). See [technical closure](PRODUCT-DEP-01-TECHNICAL-CLOSURE.md). VARIANT-DEP-01 and UNIT-COMPAT-DEP-01 exact execution approved December 20, 2026. Variant technically closed audit 216, pre/final backups 3011/3012 VERIFYONLY PASS. Compatibility technically closed audit 234, pre/final backups 3013/3014 VERIFYONLY PASS. See [Variant closure](VARIANT-DEP-01-TECHNICAL-CLOSURE.md) and [compatibility closure](UNIT-COMPAT-DEP-01-TECHNICAL-CLOSURE.md). Design approvals dated December 19, 2026 are recorded in the approval index. Apply DB-SIMPLIFY-002, OPT-001 and OPT-002. UNIT-DEP-01 audit 116 with backup 3007 PRE and 3008 final VERIFYONLY PASS is the verified predecessor. Category correction's backup exception applies to that correction.

| Artifact                                                             | SHA-256                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [PRODUCT-API-001.sql](PRODUCT-API-001.sql)                           | `aa1f12d13bdb2fd02f120270def80c44d244116a4704edc50e20d4370e1a699c` |
| [PRODUCT-API-001.manifest.json](PRODUCT-API-001.manifest.json)       | `120299a83e128f1a31fd6626eca996fb71e6c756bf0bef937d7d655f845726f8` |
| [PRODUCT-API-001.owner-verify.sql](PRODUCT-API-001.owner-verify.sql) | `49d56fbf68d4d2298c58f3320fee4aac2607eef18e73a6da018c38e20d486ff7` |
| [VARIANT-API-001.sql](VARIANT-API-001.sql)                           | `0f9d4d591748af0f54dc463e635dda0ff044875d8c37bfb9315782961f8e15c4` |
| [VARIANT-API-001.manifest.json](VARIANT-API-001.manifest.json)       | `b5ea0f6c41c2b5bd46a6f20eedf21e7f634b72f03f4b4e670bd34497d4acb9f8` |
| [VARIANT-API-001.owner-verify.sql](VARIANT-API-001.owner-verify.sql) | `5a82b6a314e2c1b4fadfda8a8d39e6a2c01b0823f643ed9ae8b3caf95a676e1b` |

## Recovery and ordinary SSMS execution

1. Obtain owner approval of the exact PRODUCT-DEP-01 SQL and manifest hashes. Keep both new capability flags disabled, quiesce application/administrative writers and reuse the established direct sa SQL Authentication connection to c23018\MYSQL, ProductFlow_Dev, with encrypted TCP and certificate validation. Verify local hashes. Use ordinary SSMS T-SQL mode; SQLCMD Mode is unnecessary. The migration is one outer batch, including nested CREATE/ALTER PROCEDURE batches under the same caller-owned transaction and TRY/CATCH rollback.
2. On the primary, complete applicable DBCC CHECKDB and establish a fresh full COPY_ONLY, CHECKSUM backup file, with actual backup-set ID greater than 3008 for Product. Run RESTORE VERIFYONLY WITH CHECKSUM and record its PASS and backup history. Capture PRE redacted business counts/digests and require all verifier checks to match. Use the existing valid prerequisite evidence as long as it remains current. The scripts have explicit target, transaction state, approval, transport, permission, recovery and predecessor gates.
3. Set session context in the qualifying SSMS query window after the owner's approval and verified backup. Fill in the actual backup-set ID; the unset placeholder stops the batch.

```sql
USE [ProductFlow_Dev];
DECLARE @verified_backup_set_id int = NULL; -- Set to the actual verified current backup ID.
IF @verified_backup_set_id IS NULL THROW 51961, 'Supply the current verified backup-set ID.', 1;
EXEC sys.sp_set_session_context N'PRODUCT_API_001_approved_manifest', N'120299a83e128f1a31fd6626eca996fb71e6c756bf0bef937d7d655f845726f8';
EXEC sys.sp_set_session_context N'PRODUCT_API_001_verified_backup_set_id', @verified_backup_set_id;
EXEC sys.sp_set_session_context N'PRODUCT_API_001_backup_verified', 1;
EXEC sys.sp_set_session_context N'PRODUCT_API_001_verification_phase', N'PRE';
```

4. Run PRODUCT-API-001.owner-verify.sql (PRE default). Require nine baseline checks, eight predecessor module hashes, 34 exact grants, three absent proposed operation records, trusted receipt CHECK with zero SMALLINT differences and zero unexpected grants. Record the 12 business table digests. Execute the complete pinned PRODUCT-API-001.sql once in that session. Expect one applied deployment audit. Stop and perform read-only reconciliation for ambiguous or failed execution; never retry based solely on a client error.
5. Set PRODUCT_API_001_verification_phase to POST using sys.sp_set_session_context and run the same verifier before performing live writes. Require 52 permissions, 63 actions, 76 role-permissions, 29 endpoints, 37 guarded grants and 11 exact module hashes. Require the three operation registry rows, trusted receipt CHECK with zero differences, new receipt count zero before live checks, unchanged business digests and applicable primary integrity PASS.
6. Perform the targeted approved live Product checks below on authorized disposable synthetic records while controlling access. Reconcile all operation receipts and audits, record actual outcomes, resolve synthetic data through owner-authorized fixture cleanup and compare relevant original business records and relationship digests. Establish and verify the required final backup file before enabling PRODUCT_FLOW_PRODUCT_WRITES_ENABLED=1 and reopening live Product writes. Preserve the explicit preview setting and defer owner UAT.

## Variant metadata successor

Only after Product technical closure, obtain separate exact VARIANT-DEP-01 execution approval. Reuse the Product technical evidence and require its applied audit, pinned preceding SQL and manifest hashes, exact prior module and grant inventory. Quiesce affected writers, verify a fresh current full COPY_ONLY, CHECKSUM backup file with RESTORE VERIFYONLY WITH CHECKSUM after Product closure (ID greater than Product execution backup ID and the recorded Product final checkpoint). Run the same applicable primary integrity and read-only PRE gates. Use the existing direct owner session and ordinary T-SQL:

```sql
USE [ProductFlow_Dev];
DECLARE @verified_backup_set_id int = NULL; -- Set to the actual verified current backup ID.
IF @verified_backup_set_id IS NULL THROW 51961, 'Supply the current verified backup-set ID.', 1;
EXEC sys.sp_set_session_context N'VARIANT_API_001_approved_manifest', N'b5ea0f6c41c2b5bd46a6f20eedf21e7f634b72f03f4b4e670bd34497d4acb9f8';
EXEC sys.sp_set_session_context N'VARIANT_API_001_verified_backup_set_id', @verified_backup_set_id;
EXEC sys.sp_set_session_context N'VARIANT_API_001_backup_verified', 1;
EXEC sys.sp_set_session_context N'VARIANT_API_001_verification_phase', N'PRE';
```

Run VARIANT-API-001.owner-verify.sql PRE. Require 52/63/76/29 registry counts, 37 grants, 11 module hashes, applied Product predecessor audit, zero unexpected grants and complete trusted receipt allowlist. Execute the entire pinned VARIANT-API-001.sql once. Capture applied audit and set VARIANT_API_001_verification_phase to POST. Require 53/64/77/30 registry counts, 38 grants, 12 module hashes, exact new registry row, trusted constraint and zero differences, zero new receipts before live checks and preserved business digests. Complete applicable integrity verification and targeted live verification, authorized fixture restoration/cleanup and verified final backup before enabling PRODUCT_FLOW_VARIANT_METADATA_WRITES_ENABLED=1. The Product flag is also required. Preserve explicit preview mode and deferred owner UAT.

## Targeted live technical verification

Product: verify authorized schema-valid creation with existing Category, fresh ID, active and unpublished initial state, null media; verify missing Category, normalization, 160/16000 UTF-16 limits and 128 KiB UTF-8 envelope, omitted legacy description and changed/empty descriptions, independent permissions, inactive metadata rules and stale expected state. Verify publish/unpublish confirmation, reject publication while inactive, effective public visibility with existing sellable Variant and price/availability rules, and unchanged prices, Variant identity and history. Exercise concurrent state-token writers, actual rollback, rejected audit and original-receipt lost-acknowledgment reconciliation. Exercise browser create, edit and publication with confirmed actions and targeted grid/detail refresh. Capture API responses and business digests without sensitive fields.

Variant: verify existing Product/SKU immutability, mixed-case exact barcode and leading zeros, omitted/null/blank barcode, 64 KiB wire limit, name normalization, stale conflict and denied roles. Verify existing Unit relation IDs and factors, prices, allocations, inventory and order history digests. Exercise competing state token, rollback, bound receipt/audit verification and confirmed live browser metadata editing. Dependent creation, units and archive/restore endpoints remain denied. Use existing authorized synthetic references or an owner-approved disposable metadata target; restore the precise original metadata. Do not construct a Variant write fixture through an unapproved creation API.

Both: keep synthetic changes within the owner-approved technical fixture plan; any new persistent disposable Product must remain unpublished after checks and be cleaned only by an explicitly authorized fixture cleanup targeting its newly generated ID with zero dependent references. Preserve operation receipts and audits. Require no unexpected direct writes or broad grants. Verify the exact receipt CHECK over all 65,536 SMALLINT values and reconcile via the preserved GWP-025 domain, with GWP-026 excluded as previously approved. The prior Category/Unit migration artifacts remain byte-preserved. Report actual live results independently from offline evidence.

Compatibility maintenance design: [UNIT-COMPAT-001](../../use-cases/UNIT-COMPAT-001.md). Variant creation and conversions require the owner-approved mapping and six-FK Unit guard extension. Product/Variant lifecycle requires authoritative stock/open-order checks and the approved Product provenance changes. Those capabilities have no enabled live routes or grants in these packages.
