# PRODUCT-LIFECYCLE-001 deployment preparation

Status December 23, 2026: DATABASE DEPLOYED ? LIVE VERIFICATION PENDING. PRODUCT-LIFECYCLE-DEP-02 applied audit 385, verified final recovery 4017. Original DEP-01 PRE failure and original pins retained. Target ProductFlow_Dev only.

| Artifact                               | SHA-256                                                          |
| -------------------------------------- | ---------------------------------------------------------------- |
| PRODUCT-LIFECYCLE-001.sql              | 11c48b60a82456d61c0a3481d13e395a0c813dfa9fb46f7822e156fe1170100b |
| PRODUCT-LIFECYCLE-001.manifest.json    | 1196dea42bbd357e7afe4f51acca1db763122e736ab4867fb4fec6d6b39e8336 |
| PRODUCT-LIFECYCLE-001.owner-verify.sql | 1958854a4d8936e3ab677825cf3865f63aae57af08c8fec7c19e5f2c8d13f549 |

## Exact package and scope

- Add nullable dbo.products.deleted_at DATETIME2(7) and deleted_by INT, restrictive user FK, trusted paired state CHECK, and deleted_by FK index. The sixteen combinations of provenance presence, active and published flags must match the approved predicate. Preserve all five original Product rows, flags, identity, metadata and media without populating provenance.
- Add guarded.ArchiveProduct (49) and guarded.RestoreProduct (50), independent Admin role 201 archive/DELETE and restore/UPDATE actions and POST bindings. Extend the existing receipt constraint and two receipt modules only. Keep prior metadata/publication, Variant conversion, Unit and Inventory module definitions unchanged.
- Registry 70/81/99/50 to 72/83/101/52; restricted grant records 125 to 127 from exactly two object EXECUTE grants to ProductFlow_GuardedExecutor. No new principal or runtime DML.
- 48 dbo tables remain; 333 to 335 columns. Capture 18 business digests and compare all 18 before/after, including the seven original Product fields, prior fourteen Inventory digests, Units, directed compatibility and Categories. Check new provenance remains NULL separately.

Actual read-only lifecycle-specific inspection 1/1 PASS confirmed seven original Product columns, five active published Products, twelve active Variants, eighteen trusted restrictive relevant FKs and the required leading indexes. Existing orders have one CANCELLED, one CONFIRMED and one READY. The current Product digest and audit 384 business checkpoint are mandatory PRE evidence. No legacy inactive Product currently exists; if encountered, restoration requires recorded archive provenance. No reclassification or backfill is authorized.

## Original mandatory execution and recovery (historical)

The original manifest context below is superseded by the corrected package and completed execution evidence.

1. Obtain exact owner approval for these three bytes. Verify all 36 prior pins, the three new pins, dependency audit 384 and final verified backup 4014, exact original and effective sa identity, target, validated encrypted TCP, zero entry transaction state and maintenance quiescence. Check absent lifecycle audit/procedures/permissions. Reuse existing owner connection. No SQLCMD Mode required.
2. Run primary CHECKDB and create a fresh full COPY_ONLY CHECKSUM backup file on the approved location. Actual RESTORE VERIFYONLY WITH CHECKSUM must pass. Record its backup ID greater than 4014. Reconcile all 125 baseline restricted grant records against audit 384. Verify current data and metadata against the recorded checkpoint. Stop on differences, including separately authorized stock/count changes, and reconcile before continuing.
3. In the qualifying session initialize exact owner approval and verified recovery context only after the actual results. Replace NULL and set the verification flag to 1 after successful verification.

```sql
EXEC sys.sp_set_session_context N'PRODUCT_LIFECYCLE_001_approved_manifest', N'1196dea42bbd357e7afe4f51acca1db763122e736ab4867fb4fec6d6b39e8336';
EXEC sys.sp_set_session_context N'PRODUCT_LIFECYCLE_001_verified_backup_set_id', NULL;
EXEC sys.sp_set_session_context N'PRODUCT_LIFECYCLE_001_backup_verified', 0;
EXEC sys.sp_set_session_context N'PRODUCT_LIFECYCLE_001_phase', N'PRE';
```

4. Execute the complete pinned PRE verifier and require two passing grids (phase and 18 digests). Execute only the exact approved Product migration once. Captured session-entry transaction state, XACT_ABORT, serializable guarded authorization lock, transaction rollback, prior module hash/receipt/checkpoint gates, exact grant delta and business data parity precede commit. Reconcile uncertain outcomes against product-lifecycle.registryDeploy before any retry; destructive restoration requires separate authorization.
5. Set PRODUCT_LIFECYCLE_001_phase to POST and execute the exact verifier. Require three passing grids, one applied audit, trusted provenance FK/CHECK with zero truth-table differences, two added columns and index, complete receipt constraint through 50 with zero SMALLINT differences, exact four registry deltas, all prior and two new module hashes, effective App EXECUTE denial and GuardedWriter EXECUTE without direct DML. Reconcile all 127 grants (125 predecessor plus exactly two). Compare all 18 digests and NULL provenance. Run final primary CHECKDB and final full COPY_ONLY CHECKSUM actual VERIFYONLY, record audit/backup IDs and evidence; no additional database creation.
6. Product lifecycle write capability ProductFlow primary flag PRODUCT_FLOW_PRODUCT_LIFECYCLE_WRITES_ENABLED remains off until the exact deployment and Delivery 1 restricted runtime identities are verified. No live application as sa. Actual SQL concurrency/receipt/audit/rollback tests require authorized disposable evidence through the restricted application identities; the current unknown central baseline must reject archive. Verified complete physical central baseline is required for actual archival and operational readiness. Keep existing publication flag separate. Existing Product metadata/publication token and modules remain compatible; lifecycle commands use their provenance-bound detail token under the same payload contract.
7. For actual archive, the exclusive shared authorization boundary blocks Order's shared boundary and concurrent opening/adjustments. Require completed central baseline, an observed zero for every associated batch at central, zero seller physical balances (including expired), and no saved references in nonterminal orders. Preserve Variant active flags. Restore only recorded archive provenance, active true, published false. No actual lifecycle, stock or opening mutation at deployment.

Dedicated feature/product-lifecycle targets develop. Do not execute Variant lifecycle before separately approved Product deployment and verified final recovery. Owner UAT deferred.

## Offline verification

Final focused test command:

```text
node node_modules/vitest/vitest.mjs run tests/unit/product-lifecycle.test.ts tests/unit/variant-lifecycle.test.ts tests/unit/product-variant-management.test.ts tests/unit/unit-management.test.ts tests/unit/inventory-opening.test.ts tests/unit/inventory-adjustment.test.ts tests/unit/inventory-read.test.ts tests/unit/catalog-management-read.test.ts tests/unit/authorization-registry.test.ts tests/unit/price-management.test.ts tests/unit/order-catalog-projection.test.ts --reporter=dot --reporter=json --outputFile.json=data/local/lifecycle-001-focused-20261223.json
```

133/133 PASS across eleven suites. The initial focused run identified two test issues, both corrected (shared security config mock and reusable Response fixture). Actual SQL Server 2022 ScriptDom 22 fragments PASS, lifecycle-specific read-only metadata inspection 1/1 PASS, existing 36 predecessor hashes and owner central-count sheet unchanged. Final scoped Prettier and ESLint, TypeScript, TypeDoc/code index (21 technical entries, 33 use cases), five project-status tests, 120 QA references, 16 OPT-001 references and generated status/efficiency checks PASS. Existing 98/98 Inventory integrated regression reused. Actual SQL concurrency/receipt/audit/rollback and live browser/API verification remain pending. Metadata source and evidence are retained in data/local/lifecycle-001-schema-evidence-20261223.test-source.ts and data/local/lifecycle-001-schema-evidence-20261223.json. No database or live application mutation.

## Actual PRODUCT-LIFECYCLE-DEP-01 PRE blocker

December 23, 2026: owner accepted LIFECYCLE-001 offline implementation and 133/133 focused regression, approved exact PRODUCT-LIFECYCLE-DEP-01 artifacts. Verified all 39 approved/pending-current hashes and three independent prepared Variant pins, corrected session-entry state capture, certificate-validated TCP sa/ProductFlow_Dev owner target, zero transactions and other sessions/requests. Confirmed no previous Product or Variant lifecycle deployment, accepted audit 384/final backup 4014, exact 125 restricted grants, original schema fingerprint (48 tables/333 columns), original counts/flags, twelve guarded module hashes and empty Inventory checkpoint. Primary CHECKDB PASS and fresh full COPY_ONLY CHECKSUM backup 4015 actual RESTORE VERIFYONLY WITH CHECKSUM PASS. Formal pinned PRE stopped with Msg 208 at line 77, Invalid object name dbo.categories. The original approved digest referenced an incorrect physical table; no migration execution attempted, no deployment audit and no POST or final backup. Read-only reconciliation 1/1 PASS confirmed dbo.product_categories exists with five columns including hierarchyid hierarchy_path, ten Category rows and successful canonical projection digest, all eighteen required physical tables, no lifecycle columns/procedures/audit or registry changes (70/81/99/50, 125 grants), backup 4015 retained. No actual business or schema writes, no migration retry, live application or Git delivery.

Prepared separate minimal PRODUCT-LIFECYCLE-DEP-02 successor SQL/manifest/verifier. Only the Category digest key/reference/projection is corrected to dbo.product_categories with id, code, label, parent_id and hierarchy_path.ToString() AS hierarchy_path, and the successor manifest binding/approval is updated. All procedure and static DDL definitions unchanged; byte transformation boundary verified, SQL Server 2022 ScriptDom 12/12 fragments PASS, original/predessor and prepared Variant 42/42 hashes preserved. No successor PRE or migration executed. Original Variant draft has the same Category digest defect and depends on the original Product manifest; preserve original Variant bytes and prepare compatible successor after Product dependency approval.

Executed direct owner test runner (1 test, PRE failed) and targeted read-only reconciliation (1/1 PASS); evidence and retained test sources under data/local/product-lifecycle-dep-01-execution-20261223.json and product-lifecycle-dep-01-category-reconciliation-20261223.json. Temporary executable tests removed.

## PRODUCT-LIFECYCLE-DEP-02 exact correction (preparation history)

| Successor artifact                                         | SHA-256                                                          |
| ---------------------------------------------------------- | ---------------------------------------------------------------- |
| PRODUCT-LIFECYCLE-001.category-digest-fix.sql              | a26689f36f0e92103ffcc21fa702e7dbf43b861e7cae7d0f30ab67d3bbbd0b83 |
| PRODUCT-LIFECYCLE-001.category-digest-fix.manifest.json    | 1f58bde40fb7b4b9351359b5063745aaa652cc78d768188f13154ee113e02da1 |
| PRODUCT-LIFECYCLE-001.owner-verify.category-digest-fix.sql | 917b069db2da4ec19bac0c8485f5e194394b4ec29f990311a944aced2bd519fe |

The successor retains the same target, Product contract, session-entry safeguards, serializable transaction, Module/receipt/permission/schema gates and mandatory formal PRE/POST and final recovery. Use the same PRODUCT_LIFECYCLE_001 session context keys, but initialize approved_manifest with the successor manifest digest only after exact owner approval. Backup 4015 is verified and retained. Reuse requires explicit owner authorization and revalidation of the unchanged checkpoint, target, quiescence, exact grants, original schema/status and data digests; otherwise establish fresh verified recovery. The preparation was separately authorized, then executed as recorded below.

## Actual PRODUCT-LIFECYCLE-DEP-02 deployment

December 23, 2026: owner approved exact PRODUCT-LIFECYCLE-DEP-02. All 45 original/current pins and exact Category digest-only SQL/manifest correction verified. Direct certificate-validated sa owner runner 1/1 PASS, zero other sessions/requests and entry transactions. Original DEP-01 never executed. Backup 4015 retained; complete 18-digest checkpoint was unavailable at failed PRE, so fresh full COPY_ONLY CHECKSUM 4016 actual VERIFYONLY PASS. Corrected PRE 2/2 PASS; one exact migration applied audit 385; POST 3/3 PASS. CHECKDB before/after PASS; final recovery 4017 VERIFYONLY PASS. Registry 70/81/99/50 to 72/83/101/52; exact restricted grants 125 to 127 (two scoped EXECUTEs), 48 tables/333 to 335 columns, all original columns unchanged. Fourteen module hashes match, receipt CHECK through 50 enabled/trusted zero SMALLINT differences, provenance FK/CHECK/index verified, all 16 archive truth-table cases match, no populated provenance. All 18 business digests and original counts/factors, publication and Variant flags match; owner central-count sheet unchanged and central stock UNRECONCILED. No business lifecycle writes or live application execution. Reuse 133/133 offline regression and accepted Inventory evidence.

Command: `node node_modules/vitest/vitest.mjs run tests/unit/product-lifecycle-dep-02-owner.test.ts --reporter=dot` (1/1 PASS; retained exact runner source and execution evidence locally). Product capability remains gated by restricted runtime verification. Original approved package and failed PRE evidence preserved.

Prepared VARIANT-LIFECYCLE-DEP-02 successor with canonical dbo.product_categories projection and explicit hierarchyid serialization, exact applied Product manifest/audit 385 and minimum recovery backup ID greater than 4017, and corresponding manifest binding. Original Variant artifacts and all prior pins preserved (48/48 including successor); reversible byte transformation and manifest semantic boundary PASS, Product 14 module hashes and 18 digest keys match, SQL Server 2022 ScriptDom 10/10 fragments and manifest formatting PASS. No Variant PRE or migration execution. Separate artifact-specific approval required.

## Owner acceptance and dependent deployment

Owner accepted audit 385 and final recovery 4017 on December 23, 2026. Variant lifecycle deployed under separately approved audit 386/final recovery 4019 with all 18 Product checkpoint digests and original Product state preserved. Both lifecycle database deployments are complete; live verification remains pending. See [Variant deployment](VARIANT-LIFECYCLE-DEPLOYMENT.md).
