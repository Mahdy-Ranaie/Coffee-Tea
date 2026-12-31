# INV-READ-001 deployment package

Status: INV-READ-DEP-02 corrected migration owner-approved and applied December 22, 2026 under audit 382. DATABASE DEPLOYED ? LIVE VERIFICATION PENDING. INV-READ-DEP-01 original PRE failure preserved. ProductFlow_Dev only. Supplier dependency audit 333 and final recovery 4008 accepted. Owner UAT deferred.

## Exact artifacts

| File                          | SHA-256                                                          |
| ----------------------------- | ---------------------------------------------------------------- |
| INV-READ-001.sql              | f1849b3324ff2a35586c67e23e835afb8f9878a07de1ea334f10b08eed39ebfe |
| INV-READ-001.manifest.json    | 63f82620894effe916abb5187af1e5d95c4481984a6351284251b1c60061f9aa |
| INV-READ-001.owner-verify.sql | 2241d981000d9e23aa736989826716e3daeeda01e9721ee09047c6a697a43ce6 |

The migration adds four read/scope permissions and trusted actions, nine role links (Admin 201 and Accountant 204 each four; Seller 202 stock.read only), four GET endpoint bindings, and one table SELECT grant on dbo.inventory_movements to ProductFlow_Runtime. Existing restricted order allocation UPDATE and sale INSERT authority is retained. The management and journal schemas, procedure receipt allowlist, new business records and write permissions are outside this slice. Scope-only actions authorize the corresponding projections within the trusted read endpoint. Existing Super Admin policy applies to the registered read actions.

## Execution and recovery gates

1. Obtain owner approval binding the three exact hashes. Verify hashes from the filesystem and confirm the target c23018\MYSQL / ProductFlow_Dev, SQL Server 2022 compatibility 160, existing encrypted validated TCP sa session, zero open transactions and owner authority. Quiesce application/business activity. Verify Supplier audit 333 and recorded final backup 4008 without repeating Supplier technical closure. The expected PRE registry is 63/74/87/42 permissions/actions/role links/endpoints. Stop and reconcile any discrepancy.
2. Confirm primary DBCC CHECKDB, recovery and rollback readiness; create a current full COPY_ONLY backup WITH CHECKSUM beyond set 4008, run actual RESTORE VERIFYONLY WITH CHECKSUM on its file, record the backup ID/path and verification evidence. No additional database creation. Restoration needs separate owner approval.
3. In the qualifying ordinary SSMS session set the following values after approval and backup verification. SQLCMD Mode is unnecessary. The unset example stops.

```sql
USE [ProductFlow_Dev];
DECLARE @verified_backup_set_id int=NULL;
IF @verified_backup_set_id IS NULL THROW 51991,'Supply current verified backup-set ID.',1;
EXEC sys.sp_set_session_context N'INV_READ_001_approved_manifest',N'63f82620894effe916abb5187af1e5d95c4481984a6351284251b1c60061f9aa';
EXEC sys.sp_set_session_context N'INV_READ_001_verified_backup_set_id',@verified_backup_set_id;
EXEC sys.sp_set_session_context N'INV_READ_001_backup_verified',1;
EXEC sys.sp_set_session_context N'INV_READ_001_phase',N'PRE';
```

4. Run INV-READ-001.owner-verify.sql PRE. Require all gates PASS, including role identities, absence of the four actions and movement SELECT, existing batch/allocation effective SELECT, exact business counts/precision and recovery context. Execute INV-READ-001.sql once, with its serializable XACT_ABORT transaction and existing exclusive authorization lock. The transaction verifies exact registry, runtime/guarded permission parity except the approved SELECT, effective App SELECT and ten complete business-table SHA-256 digests before audit/commit. Failure rolls back; reconcile any uncertain outcome using the audit and POST before retry.
5. Set INV_READ_001_phase to POST with sys.sp_set_session_context and execute the verifier. Require 67/78/96/46 exact post registry, nine scoped role links, four endpoint bindings, SELECT, matching audit and all ten business digests; preserve the 24 batches, 72 allocations, 22 nonbase conversion references and factors, 69 prices, 18 items, three invoices and historical costs. Verify CHECKDB and required recovery checkpoint with verified checksummed backup file.
6. Live application execution remains blocked until Delivery 1's restricted runtime and guarded-writer correction is integrated and verified. Only then verify current Admin, Accountant, Seller and Super Admin grants, revoked and unrelated actors, seller-only UI entry without catalog management, bounded SQL page/count and seller predicates, hidden cost fields, unknown central quantity, historical movement cost, public availability unchanged, localized read-only UI loading/empty/error/refresh, and applicable Order regression. Use valid existing data and avoid disposable business writes for this read-only slice. Record actual verification and complete technical closure separately.

## Preparation evidence

Initial focused offline regression: 46 tests across eight suites PASS. Subsequent targeted Inventory checks: 17/17 PASS, including exact manifest binding independent page route grouping and restricted identity gate. SQL Server 2022 ScriptDom parsed each SQL artifact as one batch. No database or application connection, migration execution, backup creation, Git delivery or simulated live technical closure.

Final targeted Inventory 17/17 PASS. TypeScript PASS after regenerating stale ignored Next dev/Playwright validators using the installed route type generator; scoped ESLint and Prettier PASS; Next route typegen PASS; project/source documentation validation PASS (17 technical entries, 33 use cases and five status/index tests), OPT-001 efficiency and status report checks PASS. All 24 approved predecessor execution artifact hashes and both historical proposed Category artifact hashes matched. No database or live application execution.

## INV-READ-DEP-01 execution attempt and proposed successor

December 22, 2026: INV-READ-DEP-01 owner approved three exact hashes; all matched before and after the attempt. Existing certificate-validated sa session qualified with no other ProductFlow_Dev sessions/requests, Supplier audit 333 and backup 4008 reconciled, existing Inventory audit/actions/grant absent and 63/74/87/42 PRE registry matched. Primary CHECKDB PASS and fresh full COPY_ONLY CHECKSUM backup 4009 actual RESTORE VERIFYONLY WITH CHECKSUM PASS. Pinned verifier stopped on Msg 51990 line 16. Captured transaction count/state 0/0 while the compound check evaluated XACT_STATE() as 1; other target conditions 9/9 PASS and exact combined gate FAIL, captured-state combined gate PASS. Both original SQL artifacts contain this defect; no migration execution, no deployment audit and no registry/permission/business changes. Guard-only successor SQL and verifier draft parsed as one SQL Server 2022 batch each; unchanged manifest hash. Proposed corrected read-only PRE diagnostic 6/6 grids PASS, no formal successor approval. Captured 10 business digests (empty movement digest NULL), 119 restricted-principal grant rows and 22 conversion references/factors (1,2 factor 1000 x11; 1,3 factor 250 x11) for later checkpoint reconciliation. SQL originals preserved and no app execution. Retain backup 4009 pending unchanged-checkpoint confirmation; exact INV-READ-DEP-02 approval required. Owner UAT deferred.

The session-entry capture is the only byte change to either successor. The manifest is unchanged. The original SQL and verifier pins remain preserved; formal successor execution requires new owner authorization.

| Proposed artifact                              | SHA-256                                                          |
| ---------------------------------------------- | ---------------------------------------------------------------- |
| INV-READ-001.session-gate-fix.sql              | 05873eb866e2fe84907ccccf06b51ea1226cc07fe62f1496e50cd87a435863b3 |
| INV-READ-001.manifest.json                     | 63f82620894effe916abb5187af1e5d95c4481984a6351284251b1c60061f9aa |
| INV-READ-001.owner-verify.session-gate-fix.sql | 8da5b1ca221e7a319d312265d9282bb8715033ac2360d1ec311709fd307a865f |

Resume using the existing direct-owner connection, verified backup 4009 and recorded checkpoint only if current target/quiescence, audit absence, business digests and grant baseline still match and recovery readiness remains current. Capture formal approved successor PRE, execute exactly once, verify POST and final recovery under the existing runbook. Do not execute either original defective script or unapproved successor.

Ignored local evidence: data/local/inv-read-dep-01-execution-20261222.json; data/local/inv-read-dep-01-pre-gate-diagnostic-20261222.json; data/local/inv-read-dep-01-remaining-pre-diagnostic-20261222.json; data/local/inv-read-dep-01-reconciliation-checkpoint-20261222.json. Matching diagnostic/runner sources preserved. Temporary executable test copies removed.

## INV-READ-DEP-02 actual deployment and recovery

December 22, 2026: INV-READ-DEP-02 owner approved exact corrected SQL and verifier with unchanged manifest. Verified all five original/successor file hashes and exact gate-only byte differences. On certificate-validated sa/ProductFlow_Dev session, zero transactions, other target sessions and requests, original migration audit and new registry/grant absent; prior 63/74/87/42 registry, ten business digests, 119 restricted-principal grant rows and 22 conversion references/factors matched. Retained primary CHECKDB PASS and revalidated actual backup file 4009 using RESTORE VERIFYONLY WITH CHECKSUM; reused backup 4009. Formal corrected PRE six grids PASS, a single corrected migration execution applied audit 382, formal corrected POST eight grids PASS; exact 67/78/96/46 post registry, four read/scope actions, nine role links, four GET bindings and one ProductFlow_Runtime SELECT on inventory_movements. Effective ProductFlow_App Inventory SELECT 3/3 PASS, restricted grants 119 to 120 solely approved SELECT, same principal identities. Ten business SHA-256 digests match (empty movement digest NULL); 24 batches, 72 allocations, zero sales movements, 34 VariantUnit rows (22 nonbase conversions, factor 1000 and 250 each 11), 69 prices, three orders, four revisions, 18 items, three invoices preserved. Final CHECKDB PASS, final full COPY_ONLY CHECKSUM backup 4010 and actual VERIFYONLY PASS. Exact five artifact hashes still match. Direct-owner runner one test PASS. Original failed PRE and artifact pins preserved. DATABASE DEPLOYED ? LIVE VERIFICATION PENDING; active runtime security correction not integrated, no live application execution or capability cutover. Owner UAT deferred.

| Result                                               | Evidence                                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Corrected artifact integrity and correction boundary | PASS, all five original/successor pins and exact capture-only difference             |
| Current recovery checkpoint                          | Backup 4009 revalidated and reused; unchanged 10 business digests and 119 grant rows |
| Formal PRE                                           | 6/6 PASS                                                                             |
| Migration                                            | Applied once, authorization audit 382                                                |
| Formal POST                                          | 8/8 PASS                                                                             |
| Registry                                             | 67 permissions / 78 actions / 96 role links / 46 endpoints                           |
| Restricted SQL permissions                           | 119 to 120, exact one movement SELECT grant, effective App SELECT 3/3                |
| Business data                                        | 10/10 digests and counts match; all 22 nonbase conversion factors retained           |
| Final recovery                                       | CHECKDB PASS; backup 4010 COPY_ONLY CHECKSUM, VERIFYONLY PASS                        |
| Live application                                     | NOT RUN; restricted runtime security correction pending                              |

Direct-owner evidence: data/local/inv-read-dep-02-execution-20261222.json and preserved data/local/inv-read-dep-02-execution-20261222.test-source.ts. The temporary executable test was removed. Original DEP-01 evidence remains intact. No further execution of either migration; reconcile existing audit 382 if future status review is required. The dedicated feature/inventory-read PR includes the original and corrected artifacts. INV-BATCH-001 awaits separate owner authorization.

December 23 INV-CLOSURE-001 current read-only reconciliation confirmed applied audit 382, exact manifest, current historic business digest and grant parity; existing PRE/POST and recovery results reused. Live verification remains gated. See [consolidated reconciliation](INV-CLOSURE-001-RECONCILIATION.md).
