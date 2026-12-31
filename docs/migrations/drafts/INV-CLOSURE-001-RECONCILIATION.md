# INV-CLOSURE-001 - Consolidated Inventory reconciliation

## Current approved status

**Inventory functional implementation and database deployment complete ? technical closure pending.** Owner accepted INV-ADJUST-DEP-01 audit 384 on December 23, 2026.

| Verified checkpoint             | Result                                        |
| ------------------------------- | --------------------------------------------- |
| Inventory deployments           | Read 382, Batch 383, Adjustment 384           |
| Artifact integrity              | 36/36 PASS                                    |
| Adjustment mandatory PRE / POST | 2/2 and 3/3 PASS                              |
| Recovery                        | 4013 and 4014 actual CHECKSUM VERIFYONLY PASS |
| Database integrity              | CHECKDB PASS                                  |
| Guarded module hashes           | 4/4 match                                     |
| Restricted SQL grants           | 125, exact approved increment                 |
| Schema                          | 48 tables, 333 columns; unchanged fingerprint |
| Business-data preservation      | 14/14 full and 11/11 historical digests match |
| Receipt constraint              | Enabled, trusted, zero SMALLINT differences   |
| Integrated regression           | 98/98 PASS, reused                            |

Pending gates:

- Delivery 1 runtime security correction.
- Actual SQL concurrency and rollback verification.
- Operation-level receipt reconciliation.
- Live API and browser verification.
- Physical central-stock reconciliation.
- Operational readiness, including authoritative public availability.
- Owner UAT (deferred).

Retain INV-SCOPE-SIMPLIFY-001 and all deferred transfers, allocation/clearance and independent FIFO redesign exclusions. Preserve three dedicated Inventory feature PR groups targeting develop. Product and Variant lifecycle management is the registered next functional milestone, subject to separate owner authorization and the approved stock/nonterminal-order safeguards.

## Historical reconciliation before Adjustment deployment

December 23, 2026. **Offline implementation and integrated verification complete; technical closure pending.** Verification authorized by the owner. No migration execution, backup creation, restoration, stock registration, application execution or Git delivery took place during this milestone.

## Approved scope and independent status

| Item                          | Status                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| INV-DESIGN-001                | D01–D09 approved in INV-READ-001; D10 carried forward; INV-SCOPE-SIMPLIFY-001 retained                             |
| INV-READ-001                  | Offline implemented; INV-READ-DEP-02 audit 382 deployed and technically verified at the database layer             |
| INV-BATCH-001                 | Offline implemented; INV-BATCH-DEP-01 audit 383 deployed with empty central/journal schema and nullable provenance |
| INV-ADJUST-001                | Offline implemented; INV-ADJUST-DEP-01 exact execution approval and deployment pending                             |
| Integrated regression         | 98/98 effective unique focused tests PASS after two receipt expectation corrections                                |
| Live application verification | Pending restricted runtime security correction and Adjustment deployment                                           |
| Runtime security              | Normal primary configuration still permits the owner identity; Inventory fails closed                              |
| Physical reconciliation       | UNRECONCILED; owner sheet has 24 original identities and blank verified quantities/evidence                        |
| Operational readiness         | Pending deployment, live verification and actual complete physical count; authoritative public availability gated  |
| Git delivery                  | Three independent feature groups targeting develop; separate approvals pending                                     |
| Owner UAT                     | Deferred                                                                                                           |

Authorized Inventory retrieval, precise seller scope and cost/movement disclosure, bounded SQL queries, opening evidence, nullable historical provenance, unique Variant/batch-number identity, explicit complete baseline attestation, single-location adjustments, mandatory reason and verified increase rules, expected quantity/version, atomic journal/audit/receipt and confirmation/draft recovery are implemented. The original Order FIFO path, confirmation shortage warning, completion-time eligible-stock deduction and cancellation behavior are preserved. Current receipt reconciliation builds on the existing authorization lock and allocation version checks. Offline verification uses synthetic fixtures and pinned SQL contracts.

INV-ALLOC-001 and INV-FIFO-001 remain deferred as independent milestones. No new transfer, allocation creation, clearance or commercial receiving operation is introduced. Adjustment contracts accept exactly one known location, one direction and one posting. Public availability cutover, actual opening registration, Product/Variant lifecycle activation and purchasing remain gated by their approved prerequisites.

## Integrated regression and quality

Executed:

```text
node node_modules/vitest/vitest.mjs run tests/unit/inventory-read.test.ts tests/unit/inventory-opening.test.ts tests/unit/inventory-adjustment.test.ts tests/unit/sql-order-allocations.test.ts tests/integration/order-workflow.test.ts tests/integration/order-http-contracts.test.ts tests/unit/authorization-registry.test.ts tests/unit/order-catalog-projection.test.ts tests/unit/unit-management.test.ts tests/unit/product-variant-management.test.ts --reporter=dot --reporter=json --outputFile.json=data/local/inv-closure-001-focused-20261223.json
node node_modules/vitest/vitest.mjs run tests/unit/unit-management.test.ts tests/unit/product-variant-management.test.ts --reporter=dot --reporter=json --outputFile.json=data/local/inv-closure-001-receipt-regression-retest-20261223.json
node node_modules/typescript/bin/tsc --noEmit --incremental false
```

The initial run produced 96 PASS and two FAIL out of 98. The two failures were stale test assertions for the current guarded receipt reader allowlist ending at Supplier procedure 46. Updated the two tests to preserve exact historical sets and extend verified staged membership by opening 47 and adjustment 48; additionally verified manifests' preceding module hashes. The affected two-suite retest passed 45/45, and the eight unaffected suites contribute 53 passing tests. Effective integrated verification 98/98 across ten suites. No production source or pinned artifact changes. Scoped ESLint, TypeScript and scoped Prettier PASS. Documentation checks passed: TypeDoc and project index (19 technical entries, 33 use cases), five project-status tests, 120 QA references, 16 OPT-001 references and generated project-status/efficiency checks. The historical two ADR-26 documentation tooling assertion failures remain recorded from their prior run; no unrelated tooling rerun was performed.

The synthetic adjustment/Order FIFO models exercise both winner orders, preserve original per-batch cost and reject insufficient/stale state. The Order allocation persistence regression verifies versioned compare-and-set and rollback. Existing guarded tests verify receipt reconciliation, malformed input, scope, confirmation controls and targeted invalidation. Actual SQL adjustment contention in both schedules, failed/duplicate receipt/audit behavior and live browser/API verification remain pending. D10 lifecycle activation stays gated.

## Database checkpoint and recovery

Reused successful deployment evidence:

| Deployment        |    Applied audit | PRE/POST      | Recovery                                                 | Restricted grant delta                                         |
| ----------------- | ---------------: | ------------- | -------------------------------------------------------- | -------------------------------------------------------------- |
| INV-READ-DEP-02   |              382 | 6/6, 8/8 PASS | 4009 reused and 4010 final VERIFYONLY PASS; CHECKDB PASS | 119 to 120; SELECT on inventory_movements only                 |
| INV-BATCH-DEP-01  |              383 | 2/2, 3/3 PASS | 4011 and 4012 VERIFYONLY PASS; CHECKDB PASS              | 120 to 124; three scoped SELECT plus opening procedure EXECUTE |
| INV-ADJUST-DEP-01 | Pending approval | Pending       | Mandatory fresh recovery safeguards pending              | Proposed one EXECUTE, 124 to 125                               |

The original INV-READ-DEP-01 PRE session-state failure remains historical and unexecuted. All corrected and original pinned bytes remain preserved.

Ran `node node_modules/vitest/vitest.mjs run tests/integration/inv-closure-001-owner-reconcile.test.ts --reporter=dot`. A single read-only direct-owner reconciliation using the established certificate-validated TCP sa configuration passed 1/1. This was administrative SQL inspection; no application execution was initiated. It specifically obtained all seven index definitions because the earlier deployment's formal index gate independently verified the filtered batch-number index but the saved physical-schema grid contained columns, foreign keys and CHECKs only. The same read confirmed the current audit, registry, exact grant inventory, current business digests and empty opening/adjustment checkpoint. No CHECKDB, backup or migration was repeated.

- Current 69 permissions, 80 actions, 98 role links, 49 endpoint bindings; exact 124 restricted grants and same four restricted principals as the audit 383 checkpoint.
- Applied audit IDs 382/383 and both approved manifest hashes matched. Adjustment deployment audit, procedure, permission and receipt absent/zero.
- Three current guarded module hashes match audit 383 and the Batch manifest (RegisterInventoryOpening, RecordVerifiedRejection, ReadOperationReceipt). The pending Adjustment extension has separately pinned offline verification.
- Reused earlier 21 inspected columns, seven trusted restrictive FKs, and six enabled/trusted checks including the complete receipt constraint. The seven current new index definitions matched exact key columns, uniqueness, filters and enabled status.

| Index                               | Key columns                                                    |
| ----------------------------------- | -------------------------------------------------------------- |
| UX_inventory_batches_variant_number | variant_id, batch_number; unique and filtered for known number |
| IX_inventory_batches_supplier       | supplier_id                                                    |
| UX_inventory_stock_complete         | kind; unique and filtered for BASELINE_COMPLETE                |
| IX_inventory_stock_actor            | actor_id                                                       |
| IX_inventory_post_operation         | operation_id                                                   |
| IX_inventory_post_central           | central_batch_id                                               |
| IX_inventory_post_seller            | seller_allocation_id                                           |

Current 11/11 historical business digests match exactly: 24 original batches, 72 seller allocations, zero sale movements, 34 VariantUnit rows including 22 conversions, 69 prices, three orders, four revisions, 18 items, three invoices and zero Suppliers. Eleven g → kg references retain factor 1000 and eleven g → pack references retain factor 250. Existing costs, prices, allocations, order/revision/item and invoice snapshots therefore match the recorded audit 383 baseline. No authorized business changes since that checkpoint were observed. The zero management operation/posting rows and zero opening/adjustment receipts confirm absence of disposable Inventory mutation records. Original provenance remains NULL.

All 36 pinned artifact hashes (33 predecessor and three Adjustment package files) match. The owner count sheet SHA-256 remains 72d032c30ae4d5aca79fc44fd095b2035458ed5a06694e7c30264287e9dd2255, with all 24 quantity and evidence cells blank. Central balance rows zero means unknown/unreconciled across the current baseline. Actual owner-count attestation must precede authoritative central stock. No authoritative public availability cutover.

Current runtime security remains blocked by Delivery 1. The repository's primary development configuration still accepts sa and Inventory's capability guard requires the existing distinct restricted runtime and guarded-writer identity. Read-only owner administration does not establish restricted runtime application verification.

Evidence retained under data/local/:

- inv-read-dep-02-execution-20261222.json and test-source.ts
- inv-batch-dep-01-execution-20261223.json and test-source.ts
- inv-closure-001-focused-20261223.json
- inv-closure-001-receipt-regression-retest-20261223.json
- inv-closure-001-owner-reconciliation-20261223.json and inv-closure-001-owner-reconcile-20261223.test-source.ts

The temporary direct-owner executable test was removed after passing. Historical PRE, POST, recovery and initial failing regression evidence remain available.

## Remaining gates and delivery

1. Obtain exact owner approval for [INV-ADJUST-DEP-01](INV-ADJUST-DEPLOYMENT.md), then perform its mandatory PRE, recovery, execution, POST and final recovery under the existing owner workflow.
2. Integrate and verify the Delivery 1 restricted runtime security correction, then perform remaining Inventory live API/browser and actual SQL adjustment/Order contention, rollback, audit and receipt checks. Use only separately authorized disposable input for any mutation tests.
3. Obtain verified physical central-stock count, register actual opening through the approved guarded workflow, and reconcile the complete baseline before operational readiness and any public availability cutover. Owner UAT remains deferred.

Under OPT-003 retain feature/inventory-read, feature/inventory-batch and feature/inventory-adjustment targeting develop. Attach closure evidence to affected delivery records. During independent reconstruction, advance the shared Unit and Product/Variant receipt expectation first to 47 in the Batch feature and then 48 in the Adjustment feature, retaining exact staged continuity and each test's full-domain historical assertions. Commit, push, PR and merge gates remain separate. No separate verification-only feature PR.

Recommended next Catalog milestone is Product and Variant lifecycle readiness (archive/restore under previously approved PRODUCT-API-D04, VARIANT-API-D05 and INVENTORY-API-D10). Execution remains dependent on authoritative central/seller stock and nonterminal-order checks under the approved lock boundary. Recommend HIGH reasoning. Separate owner authorization required for design or implementation.

## Subsequent deployment checkpoint

INV-ADJUST-DEP-01 applied once under audit 384 on December 23, 2026 with mandatory PRE/POST, grant and business parity, CHECKDB and backup 4013/4014 VERIFYONLY PASS. See [actual deployment](INV-ADJUST-DEPLOYMENT.md). This updates the deployment status of the earlier reconciliation. Actual SQL/live verification remains pending restricted runtime security; closure resumption has not begun. Owner UAT deferred.

## Incremental closure reconciliation after audit 384

Current status is DATABASE DEPLOYED ? LIVE VERIFICATION PENDING. December 23, 2026: owner reaffirmed the same three INV-ADJUST-DEP-01 pinned artifacts and authorized incremental INV-CLOSURE-001 evidence synchronization. Exact current package matches the existing executed pins. Reused applied audit 384, mandatory PRE 2/2 and POST 3/3, checksummed backup 4013 and final 4014 actual VERIFYONLY PASS, CHECKDB before/after PASS, 36/36 recorded pins, four guarded module hashes, trusted receipt CHECK with zero SMALLINT differences and exact restricted grant increase 124 to 125. All fourteen full and eleven historical business digests and original counts/factors match; schema unchanged, zero adjustment/opening receipts and management rows, central stock unreconciled and owner sheet unchanged. All three Inventory database deployments complete (382/383/384). Retained 98/98 integrated regression. Existing execution reused; no migration replay, new recovery or repeated consolidated verification.

Delivery 1 restricted runtime security correction and approved restricted verification identities remain required for actual concurrency, receipt/journal/audit, rollback and live API/browser tests. Actual central opening and operational readiness require complete verified owner physical evidence; public availability cutover remains gated. Product/Variant lifecycle implementation requires separate authorization. Owner UAT deferred. The earlier pre-adjustment reconciliation is retained as historical evidence.
