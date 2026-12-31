# VARIANT-LIFECYCLE-001 deployment preparation

Status December 23, 2026: DATABASE DEPLOYED ? LIVE VERIFICATION PENDING. VARIANT-LIFECYCLE-DEP-02 applied audit 386, final recovery 4019. Owner accepted Product dependency audit 385/final recovery 4017. Original package preserved.

| Artifact                               | SHA-256                                                          |
| -------------------------------------- | ---------------------------------------------------------------- |
| VARIANT-LIFECYCLE-001.sql              | 4a30bbb443ce9b10069798e7bf9be086fcc2e698eb013e3b9b875ce327a9cdaf |
| VARIANT-LIFECYCLE-001.manifest.json    | 9450fdd39b7c9eb1fb2fd7cba98464cd8f2feefab91650311c5c20f8797a9735 |
| VARIANT-LIFECYCLE-001.owner-verify.sql | fc2598fb6f6b618e07cb857e6e58c83f95acfbc77e31ac02f8ea2059c8d4a8b8 |

## Exact scope

- Add guarded.ArchiveVariant (51) and guarded.RestoreVariant (52), independent archive/DELETE and restore/UPDATE actions, Admin 201 role links and exact POST bindings, extension of receipt CHECK and existing rejection/read receipt modules.
- Existing BIT active and guarded audit suffice. No new business tables, columns, indexes, or SQL principals. Identity, SKU, Product, Units, conversion factors, price/batch/location and historical references remain unchanged.
- Registry 72/83/101/52 to 74/85/103/54; exact restricted grants 127 to 129 from two scoped EXECUTEs. 48 tables, 335 columns unchanged from Product lifecycle. Compare 18 complete preserved business projections and Product legacy data, with no populated Product provenance at the recorded deployment checkpoint.
- Archive requires completed central baseline, existing zero central balance for each batch, all seller physical balances zero and no nonterminal order reference. Restore requires active/unarchived parent, existing exact factor-one base relation, positive unique selling relations, approved directed compatibility and precision, compatible existing price targets. Lock current Unit keys in ascending order, then Product and Variant. No automatic reverse or transitive mapping, conversion change, publication or parent change.
- Current Variant detail canonical token is unchanged; independently revalidate actual eligibility under the exclusive shared authorization boundary. Existing Order/Inventory behavior unchanged.

## Mandatory execution and recovery

1. Obtain separate exact artifact approval. Reuse Product lifecycle verified dependency and Inventory audit 384. Verify all 36 historical pins, original and applied Product lifecycle pins, original Variant pins and three Variant successor pins (48 total). Reconcile applied Product manifest hash, exact 127 restricted grant records, 18 Product checkpoint digests, current schema and no preexisting Variant lifecycle deployment. Direct administrative connection uses existing certificate-validated TCP sa exclusively on ProductFlow_Dev; no SQLCMD Mode. Require original/effective identity, zero entry transactions and quiescence.
2. Run mandatory primary CHECKDB; fresh full COPY_ONLY CHECKSUM backup and actual RESTORE VERIFYONLY WITH CHECKSUM. Backup ID must exceed prior Product lifecycle final recovery ID; record exact verified ID and prerequisite evidence. Stop for unexpected current business changes or any integrity/security mismatch. No additional database creation.
3. Set the exact session approval context after recovery and authorization. Replace NULL with verified backup ID; set verification to 1 only after actual PASS.

```sql
EXEC sys.sp_set_session_context N'VARIANT_LIFECYCLE_001_approved_manifest', N'e38c4ea96fbe08c8f5d0b7cda0ee298bd5780309feb61d9e783ae79fe1074fba';
EXEC sys.sp_set_session_context N'VARIANT_LIFECYCLE_001_verified_backup_set_id', NULL;
EXEC sys.sp_set_session_context N'VARIANT_LIFECYCLE_001_backup_verified', 0;
EXEC sys.sp_set_session_context N'VARIANT_LIFECYCLE_001_phase', N'PRE';
```

4. Execute mandatory pinned PRE verifier and require two passing grids with 18 digests. Execute the exact approved migration once. Session-entry state, serializable transaction, exclusive guarded lock, XACT_ABORT/TRY-CATCH rollback, prior/current receipt allowlist and module hashes, exact registry/grant and data parity must pass before audit and commit.
5. Set VARIANT_LIFECYCLE_001_phase to POST and execute pinned verifier. Require three passing grids; applied variant-lifecycle.registryDeploy audit, 18 digests match, all four registry increments and exact two EXECUTEs (127 to 129), module hash results, enabled/trusted receipt CHECK through 52, zero SMALLINT differences, effective App EXECUTE denial and GuardedWriter scoped EXECUTE/no direct DML. All tables, columns and historic data unchanged, no actual lifecycle receipts. Verify final CHECKDB and final actual checksummed COPY_ONLY backup VERIFYONLY. Record audit, backup IDs and parity. Reconcile uncertain outcome before retry; destructive restoration needs separate approval.
6. PRODUCT_FLOW_VARIANT_LIFECYCLE_WRITES_ENABLED remains off until its exact deployment, existing Product lifecycle and Variant conversion prerequisites and restricted security verification. Perform actual SQL contention, stale/duplicate receipt, rollback, role and browser tests with authorized disposable fixtures after Delivery 1 security correction. No live application with sa. The physical central count remains a prerequisite for actual archive and operational readiness. Preserve deferred Inventory transfers/clearance, historic FIFO and public availability gates.

Dedicated feature/variant-lifecycle targets develop; Product lifecycle is its preceding feature. Owner UAT deferred.

## Offline verification

Final focused test command:

```text
node node_modules/vitest/vitest.mjs run tests/unit/product-lifecycle.test.ts tests/unit/variant-lifecycle.test.ts tests/unit/product-variant-management.test.ts tests/unit/unit-management.test.ts tests/unit/inventory-opening.test.ts tests/unit/inventory-adjustment.test.ts tests/unit/inventory-read.test.ts tests/unit/catalog-management-read.test.ts tests/unit/authorization-registry.test.ts tests/unit/price-management.test.ts tests/unit/order-catalog-projection.test.ts --reporter=dot --reporter=json --outputFile.json=data/local/lifecycle-001-focused-20261223.json
```

133/133 PASS across eleven suites. The initial focused run identified two test issues, both corrected (shared security config mock and reusable Response fixture). Actual SQL Server 2022 ScriptDom 22 fragments PASS, lifecycle-specific read-only metadata inspection 1/1 PASS, existing 36 predecessor hashes and owner central-count sheet unchanged. Final scoped Prettier and ESLint, TypeScript, TypeDoc/code index (21 technical entries, 33 use cases), five project-status tests, 120 QA references, 16 OPT-001 references and generated status/efficiency checks PASS. Existing 98/98 Inventory integrated regression reused. Actual SQL concurrency/receipt/audit/rollback and live browser/API verification remain pending. Metadata source and evidence are retained in data/local/lifecycle-001-schema-evidence-20261223.test-source.ts and data/local/lifecycle-001-schema-evidence-20261223.json. No database or live application mutation.

Original Product deployment PRE stopped on Category physical digest; no Product or Variant deployment occurred. This original Variant package shares the incorrect Category digest and its Product manifest dependency needs a compatible successor. Preserve original pins; separate successor preparation and execution approval follow the Product resolution.

## VARIANT-LIFECYCLE-DEP-02 successor (preparation history)

Prepared VARIANT-LIFECYCLE-DEP-02 successor with canonical dbo.product_categories projection and explicit hierarchyid serialization, exact applied Product manifest/audit 385 and minimum recovery backup ID greater than 4017, and corresponding manifest binding. Original Variant artifacts and all prior pins preserved (48/48 including successor); reversible byte transformation and manifest semantic boundary PASS, Product 14 module hashes and 18 digest keys match, SQL Server 2022 ScriptDom 10/10 fragments and manifest formatting PASS. No Variant PRE or migration execution. Separate artifact-specific approval required.

| Artifact                                                   | SHA-256                                                          |
| ---------------------------------------------------------- | ---------------------------------------------------------------- |
| VARIANT-LIFECYCLE-001.category-digest-fix.manifest.json    | e38c4ea96fbe08c8f5d0b7cda0ee298bd5780309feb61d9e783ae79fe1074fba |
| VARIANT-LIFECYCLE-001.category-digest-fix.sql              | 6e81dfa996ee1e042107b3ce891f388312871079506d4071ef9592f6766c51e2 |
| VARIANT-LIFECYCLE-001.owner-verify.category-digest-fix.sql | c7d21ac1c2c2909ebbdf8ef4450e8db65a0daadf718276b685e71214376be1b0 |

Use the successor manifest SHA-256 in `VARIANT_LIFECYCLE_001_approved_manifest`; require verified Product audit 385 and final recovery 4017, exact 127 restricted grants and all 18 predecessor digests. Fresh backup must exceed 4017, then mandatory successor PRE, execution, POST and final recovery. Preserve original package as historical evidence. No SQLCMD Mode required. Subsequent exact authorization and execution recorded below.

## Actual VARIANT-LIFECYCLE-DEP-02 deployment

December 23, 2026: owner accepted PRODUCT-LIFECYCLE-DEP-02 audit 385/final recovery 4017 and explicitly approved exact VARIANT-LIFECYCLE-DEP-02 successor. Verified 48/48 pins and reversible correction boundary (canonical Category table, deterministic hierarchyid serialization, exact unique Product audit 385/manifest and backup threshold 4017). Direct certificate-validated sa owner runner 1/1 PASS, zero entry transactions/other target sessions or requests. Variant never previously executed; accepted audits 384/385, 127 grants, original schema and module/data checkpoint verified. Fresh full COPY_ONLY CHECKSUM backup 4018 and actual VERIFYONLY PASS required by pinned backup ID greater than 4017. PRE 2/2 PASS; one exact Variant migration applied audit 386; POST 3/3 PASS. CHECKDB before/after PASS; final recovery 4019 actual VERIFYONLY PASS. Registry 72/83/101/52 to 74/85/103/54; exact restricted grant delta 127 to 129 (two scoped EXECUTEs to existing GuardedExecutor), existing principals unchanged. All 48 tables and 335 columns unchanged, 16 guarded module hashes match, receipt CHECK enabled/trusted zero SMALLINT differences through 52, Product FK/CHECK/index and 16-case provenance truth table unchanged. All 18 digests, original counts/IDs, 22 conversions and factors, five published active Products and twelve active Variants match the Product checkpoint; Product audit unchanged; no lifecycle receipts or populated provenance. Central stock UNRECONCILED and owner count sheet unchanged. No actual lifecycle or stock writes; no live application or Git delivery operations. Reused accepted 133/133 lifecycle and 98/98 Inventory regression.

Command: `node node_modules/vitest/vitest.mjs run tests/unit/variant-lifecycle-dep-02-owner.test.ts --reporter=dot` (1/1 PASS; exact runner source and execution evidence retained locally). Product and Variant database deployments complete; live and actual SQL verification remain pending.
