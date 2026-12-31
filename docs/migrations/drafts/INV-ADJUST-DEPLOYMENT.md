# INV-ADJUST-001 deployment preparation

Status on December 23, 2026: owner-accepted offline implementation; INV-ADJUST-DEP-01 applied once under audit 384 (DATABASE DEPLOYED ? LIVE VERIFICATION PENDING). Target ProductFlow_Dev on the established certificate-validated sa SQL Authentication connection. INV-BATCH-DEP-01 audit 383 and final backup 4012 VERIFYONLY PASS are the recorded dependency. Owner UAT deferred.

## Exact package

| Artifact                        | SHA-256                                                          |
| ------------------------------- | ---------------------------------------------------------------- |
| INV-ADJUST-001.sql              | 811e656ad2159dad3f2f108401a306c302f22a724edc9aa9a12d8ac16150187a |
| INV-ADJUST-001.manifest.json    | 4af95becf7c9229056fcfbe943d1e7b3ea6122a6e5916b8923953638afeaa313 |
| INV-ADJUST-001.owner-verify.sql | f1ec022a853ed7dfcfa083de93f17834e852e8dcbae6a504b3b6e6b0a7109229 |

The migration adds guarded.AdjustInventoryStock (receipt procedure 48), extends the trusted receipt CHECK and precisely extends guarded.RecordVerifiedRejection and guarded.ReadOperationReceipt. It leaves guarded.RegisterInventoryOpening unchanged. Registry counts for permissions/actions/role links/endpoints change from 69/80/98/49 to 70/81/99/50. Admin role 201 obtains inventory.adjustments.create and its exact POST endpoint. Existing Super Admin resolution applies. ProductFlow_GuardedExecutor receives one object-level EXECUTE grant; restricted-principal grant inventory 124 to 125. No new business tables, columns, SQL principals or runtime direct-write grants. Deployment creates no stock or journal entries.

## Mandatory recovery and execution

1. Obtain explicit owner authorization for the three exact hashes. Verify the 33 prior approved pins, dependency audit 383, final backup 4012, current target, original and effective sa identity, encrypted certificate-validated TCP session, session-entry transaction count/state zero, and maintenance quiescence. Stop if unexpected activity or execution evidence exists. Use ordinary SSMS (SQLCMD Mode is unnecessary) or the established direct owner workflow. Use ProductFlow_Dev exclusively.
2. Run primary DBCC CHECKDB and create a fresh full COPY_ONLY CHECKSUM backup file on the established approved backup location. Record the backup ID greater than 4012 and actual RESTORE VERIFYONLY WITH CHECKSUM PASS. No additional database creation. Retain the file, the prior recovery evidence, and an exact restricted-principal grant snapshot reconciled to audit 383's 124 records. Record the 11 historical digests and complete current 14-table digests, including empty central/journal and nullable provenance states.
3. On the same qualifying session set the following context values only after the actual owner authorization and recovery results. Replace the NULL backup ID with the verified number. The verification flag must reflect actual evidence.

```sql
EXEC sys.sp_set_session_context N'INV_ADJUST_001_approved_manifest', N'4af95becf7c9229056fcfbe943d1e7b3ea6122a6e5916b8923953638afeaa313';
EXEC sys.sp_set_session_context N'INV_ADJUST_001_verified_backup_set_id', NULL;
EXEC sys.sp_set_session_context N'INV_ADJUST_001_backup_verified', 0;
EXEC sys.sp_set_session_context N'INV_ADJUST_001_phase', N'PRE';
```

Set backup_verified to 1 after successful verification. Execute the complete pinned owner verifier in PRE. Require PASS, the exact old procedure allowlist across the SMALLINT domain, baseline data and permission/registry gates, recorded dependency, current trusted checks and FKs, unchanged 11 historic digests and current 14 table digests. Any mismatch stops deployment. No bypass or direct writes.

4. Execute the approved migration once. It captures session-entry transaction state before the compound identity gate, takes a serializable exclusive guarded authorization lock, reconciles the dependency and recovery marker, and verifies module, allowlist, grant and data parity before the applied audit and commit. XACT_ABORT and TRY/CATCH roll back on failure. For uncertain results inspect inventory-adjust.registryDeploy and reconcile the existing state before deciding on recovery. A destructive restore requires separate owner approval.
5. Set INV_ADJUST_001_phase to POST in the same session and run the complete pinned verifier. Require PASS, exact new registry/policy/role/endpoint, exact new procedure hashes and trusted receipt CHECK, effective guarded-writer EXECUTE and normal runtime denial, 14/14 full digests and historic checkpoint parity, one applied audit, zero adjustment receipt and stock/journal rows. Reconcile all 124 prior restricted grant records plus exactly one EXECUTE grant against the POST grant inventory. Run primary CHECKDB and create and actually verify the required final checksummed backup file. Record commands, audit ID, backup IDs, digests, grants, integrity and any deviation.
6. Live application execution remains prohibited while Delivery 1 restricted runtime correction is pending. After that gate, separately verify actual serializable adjustment-versus-Order FIFO contention in both winner orders, receipt duplicate and lost-acknowledgment handling, authorization revocation, actual SQL rollback/journal/audit parity, quantity precision, expiry and immutable original costs, browser confirmation and stale draft behavior using explicitly approved disposable evidence. Retain the 24-batch owner count sheet and require complete owner-verified physical count before registering actual central opening stock. Public availability cutover remains gated.

Seller corrections require an actual existing seller allocation and all-location correction authority. Central corrections require an actual central balance and complete baseline. Positive corrections require verified physical evidence referenced in the reason, active Product/Variant and received unexpired batch. Damage, expiry and ordinary decreases use physical stock, with expiry specifically requiring an expired batch. Seller corrections before central reconciliation are separately journaled historical operations; opening attestation observes current seller balances without replaying prior corrections. No new allocation, transfer, clearance, commercial receiving or automatic conversion changes.

Each mutation uses one posting (within the 200-posting bound), exact 4,096-byte request limit, deterministic Unit/Product/Variant/batch/location dependency locks under the existing exclusive authorization boundary, actual balance/version CAS, exact nonnegative quantity and monetary overflow handling, historic batch cost, atomic balance, journal, audit and guarded receipt. Existing Order uses the shared authorization boundary and allocation version checks. Existing order confirmation/completion/cancellation and FIFO code are preserved.

## Offline evidence

The focused run passed 51 tests across seven suites, including nine new adjustment tests. Initial invalid quantity test exposed a Zod refinement path passing an untransformed value; the validation now rejects it safely and the rerun passed. TypeScript passed. SQL Server 2022 ScriptDom parsed five migration/verifier fragments. All 33 previously approved hashes matched; owner count sheet matched the recorded SHA-256. Synthetic FIFO winner-order models and guarded transaction mocks passed; actual SQL concurrency, migration PRE/POST and live browser/API verification remain outstanding. No database or application execution was performed.

Final focused commands and results:

- `node node_modules/vitest/vitest.mjs run tests/unit/inventory-adjustment.test.ts tests/unit/inventory-opening.test.ts tests/unit/inventory-read.test.ts tests/unit/sql-order-allocations.test.ts tests/integration/order-workflow.test.ts tests/integration/order-http-contracts.test.ts tests/unit/authorization-registry.test.ts --reporter=dot` ? 7 suites, 51/51 tests.
- `node node_modules/typescript/bin/tsc --noEmit --incremental false` ? PASS.
- Scoped ESLint and Prettier on the edited TypeScript ? PASS.
- `npm run docs:code:check` ? 19 technical entries, 33 use cases, five status tests and TypeDoc PASS.
- `node scripts/test-report.cjs`, `node scripts/check-project-index.cjs --check-report`, `node scripts/development-efficiency.cjs --check` ? PASS. The historical QA report was preserved and the focused results appended because regeneration from the local legacy report input would omit accepted historical evidence.

December 23 INV-CLOSURE-001 direct-owner read-only checkpoint confirmed no INV-ADJUST-DEP-01 audit, adjustment permission/procedure or receipt. All three prepared bytes and the 33 predecessor pins match. Exact execution approval remains pending. Integrated receipt continuity and FIFO regression passed after two test-only assertion updates; live SQL contention remains pending. See [consolidated reconciliation](INV-CLOSURE-001-RECONCILIATION.md).

Owner acceptance of INV-BATCH-DEP-01 audit 383 recorded December 23, 2026. Reuse accepted checkpoint and 124-grant baseline; exact INV-ADJUST-DEP-01 approval required.

## Actual deployment evidence

December 23, 2026: owner accepted offline implementation and approved exact INV-ADJUST-DEP-01 artifacts. Direct-owner runner 1/1 PASS. All 36 prior/current artifact pins verified before and after, corrected captured session-entry state gate, certificate-validated TCP sa/ProductFlow_Dev session with zero transactions and other target sessions/requests. Confirmed no previous adjustment deployment or partial state, reconciled audit 383 and final backup 4012, exact eleven historical digests and 124 restricted grants/current counts. Primary CHECKDB PASS, new full COPY_ONLY CHECKSUM backup 4013 actual RESTORE VERIFYONLY WITH CHECKSUM PASS. Formal PRE two grids PASS with fourteen full digests; exact approved migration applied once under audit 384. Formal POST three grids PASS, fourteen full and eleven historical digest parity, counts/factors unchanged. Registry 70/81/99/50 (one independent CREATE permission/action, Admin 201 role link and POST binding); 124 to 125 exact restricted grants (one guarded EXECUTE); four guarded module hashes match, receipt CHECK enabled/trusted with zero SMALLINT differences through 48, effective App EXECUTE denied and GuardedWriter EXECUTE allowed with approved restricted direct-write boundaries. All 48 dbo tables and 333 columns have identical metadata fingerprint. All 24 batches, 72 allocations, zero sale movements, 34 VariantUnit rows including 22 conversions (11 at 1000 and 11 at 250), 69 prices, three orders, four revisions, 18 items, three invoices and Supplier baseline preserved. Zero central, operation, posting, opening/adjustment receipt and known provenance rows; owner count sheet unchanged. Final CHECKDB PASS, backup 4014 actual VERIFYONLY PASS. DATABASE DEPLOYED ? LIVE VERIFICATION PENDING. No actual opening or adjustment, disposable writes, new principals, application execution, migration retry, additional database creation or Git delivery.

| Result                                      | Evidence                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| PRE and POST                                | 2/2 and 3/3 grids PASS                                                                           |
| Recovery                                    | Backups 4013 and 4014 actual CHECKSUM VERIFYONLY PASS                                            |
| Audit                                       | 384 applied once                                                                                 |
| Integrity                                   | Primary CHECKDB before and after PASS                                                            |
| Business parity                             | 14/14 full digests; 11/11 historical digests; counts and factors unchanged                       |
| Registry and grants                         | 70/81/99/50; 124 to 125 exact grants; one guarded EXECUTE                                        |
| Schema                                      | 48 dbo tables, 333 columns and table/column metadata fingerprint equal; four module hashes match |
| Receipts and journal                        | Trusted CHECK; zero SMALLINT differences; zero opening/adjustment receipts or management rows    |
| Central stock                               | UNRECONCILED; owner sheet unchanged                                                              |
| Actual SQL contention and live verification | Pending restricted runtime/verification identity gate                                            |

Executed `node node_modules/vitest/vitest.mjs run tests/integration/inv-adjust-dep-01-execute.test.ts --reporter=dot` (1/1 PASS). Exact commands, actual grids and backup history retained in data/local/inv-adjust-dep-01-execution-20261223.json and data/local/inv-adjust-dep-01-execution-20261223.test-source.ts. Temporary executable removed. No repeat migration.

Actual SQL mutation/concurrency checks (same balance, adjustment versus Order FIFO in both winner orders, stale/shortage, duplicate receipts, atomic journal/audit/receipt and rollback/cost preservation) remain pending. The Delivery 1 restricted runtime security correction and approved restricted verification identities are required; no sa application or fixture mutation execution. Existing synthetic regression reused. Verified physical evidence required for actual central opening and operational readiness; public availability remains gated. Owner UAT deferred.

Dedicated feature/inventory-adjustment delivery targets develop. Next INV-CLOSURE-001 resumption requires separate owner approval.

Owner reaffirmed exact INV-ADJUST-DEP-01 execution authorization December 23, 2026. Existing applied audit 384 and final recovery 4014 reconcile to the same pinned package; execution was not repeated. Incremental INV-CLOSURE-001 evidence update authorized.

Owner acceptance of the completed database deployment audit 384 recorded December 23, 2026. Existing verified evidence reused. Live/actual SQL verification and owner UAT remain pending.
