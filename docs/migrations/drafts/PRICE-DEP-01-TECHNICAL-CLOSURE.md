# PRICE-DEP-01 - Technical closure

Status: technically closed on December 20, 2026. Target ProductFlow_Dev, existing certificate-validated TCP sa connection. Owner UAT deferred.

## Exact execution and recovery

Owner approved the unchanged SQL, manifest and PRE/POST verifier, the three individual guarded EXECUTE grants and Admin role 201 assignments. The execution test verified all 22 pins (19 predecessor artifacts and three Price artifacts) before execution and after recovery. VARIANT-CONVERSION-DEP-01 audit 237 and predecessor backups 3015/3016 were verified from current records.

- Owner gate SPID 56, correct target/owner/transport/security, zero open transactions and zero other primary sessions/requests.
- Fresh PRE 21/21 grids PASS, 14 prior module hashes, 40 exact EXECUTE grants, zero unexpected/broad/direct grants, all 13 business digests equal to prior final recovery. Primary CHECKDB PASS.
- Fresh COPY_ONLY full backup set 4005, checksums present, undamaged and RESTORE VERIFYONLY WITH CHECKSUM PASS.
- Executed the exact approved PRICE-API-001.sql once. Deployment audit **274**, outcome applied, receipt constraint enabled/trusted and zero differing SMALLINT values.
- POST 21/21 grids PASS, 17 affected/prior module hashes, 43 exact EXECUTE grants, zero unexpected/broad/direct grants, all 13 original business digests preserved. Primary CHECKDB PASS.

| Operation | Procedure | Permission ID | Action ID | Admin assignment ID | Endpoint ID |
| --- | --- | ---: | ---: | ---: | ---: |
| Create | GWP-040 CreatePrice | 57 | 67 | 81 | 34 |
| Edit amount | GWP-041 EditPriceAmount | 59 | 69 | 83 | 36 |
| Remove | GWP-042 RemovePrice | 58 | 68 | 82 | 35 |

The transaction also extended CK_guarded_receipt_procedure and the existing RecordVerifiedRejection and ReadOperationReceipt original-id mappings, and recorded deployment audit 274. Only the individually scoped EXECUTE grants on the three new procedures were added to ProductFlow_GuardedExecutor. Final registry 58 permissions, 69 actions, 82 role-permission assignments, 36 endpoints and 43 grants. Existing 43 business tables and 74 FKs preserved.

## Actual live operation evidence

The initial live test completed 84 passing assertions, including scoped list/fixed create, maximum and zero amounts, amount-only edit, immutable identity, strict 4096/4097-byte boundary, invalid monetary and scope fields, missing reference and selling-Unit rejection, duplicate protection, stale state, physical removal, and actual subsequent quotation fixed precedence, list fallback and unavailable-price behavior. All original quote snapshots preserved. Admin and Super Admin operations verified; existing Seller/Accountant/other staff denials verified. Rollback-only inactive Product/Variant/Customer checks permitted maintenance while the real quotation service denied inactive sales eligibility.

Initial authorization probe hit CK_role_permissions_revocation because it omitted the mandatory revoked_by actor. SQL rolled back, all disposable records cleaned and 25/25 receipts reconciled. The focused resumption supplied the verified actor in the rollback-only diagnostic. 34 further assertions PASS: matching scope create and persisted-scope missing responses, individual revoked create/edit/remove, common read denial, all three actual precommit rollback cases, all three original lost-commit acknowledgments reconciled without duplicate operations, and exact audit/receipt counts.

Actual concurrency evidence includes seven schedules: three competing HTTP schedules (duplicate creation, stale competing amount edits, competing removal), both overlapping SQL Price creation/Variant conversion removal orders (first persisted; competing guarded command waited then returned CONFLICT), authorization revocation/rollback before waiting Price write, and actual Price procedure blocked by the shared order authorization boundary (51303). Earlier seven synthetic lock schedules and predicate evidence were reused separately.

## Browser verification and recovery

Three browser attempts recorded 41 passing assertions in total. First selector locator timed out because the accessible label included required/optional wording; corrected the locator. The next run verified list/fixed creation with confirmation, max/zero/exact large monetary display, amount-only edit, invalid draft preservation, competing stale conflict and corrected save, and both confirmed removals. A real HTTP acknowledgment was lost after the server committed; the staged request did not repeat the mutation and the reopened editor reconciled the exact committed amount. Its broad framenavigated assertion failed. Final targeted probe distinguished same-document navigation events from real document requests: three same-document events, zero document requests, preserved performance time origin/document marker, unchanged path and selected Variant. It also verified Accountant 404 and absent create controls, Admin sign-out and revoked binding rejection in the deployed guarded procedure. All browser checks completed. No application or pinned artifact changes were needed for the diagnostic corrections.

Five disposable Variants (127, 128, 129, 130, 131) and their 15 conversion rows were cleaned with zero order/batch/movement references. One residual synthetic Price (80) from the interrupted initial probe was removed under the approved guarded cleanup transaction after verifying no incoming Price FKs and confirming it belonged to the new synthetic Variant. All other committed Price fixture rows were removed through the guarded operations. All 43 Price receipts reconcile, including 32 applied and 11 rejected. All 43 operation audits match receipt operation/outcome/resource or reason, with exact string amounts, original identity and exclusive scope. Altered digests for all three procedures reject.

Final effective grants: ProductFlow_App retains SELECT on product_prices, price_lists and customers and has no direct Price DML or new EXECUTE; ProductFlow_GuardedWriter has all three exact EXECUTE grants and no direct Price DML. Existing Admin and supplemental Accountant read matrix preserved. All 17 final relevant module hashes match the manifest.

## Final recovery and quality gates

- Final 13 business digest grids equal PRE. All original 69 prices (68 list/1 fixed), 22 nonbase conversions (11 g to kg at 1000 and 11 g to pack at 250), three invoices/14 lines and 18 order items preserved, zero missing conversion/precision/snapshot conflicts.
- Final owner gate SPID 60, target/owner/transport/security PASS, zero transactions, other sessions or requests. Temporary loopback review server stopped; no unrelated SQL sessions required disconnection.
- Final primary CHECKDB PASS and COPY_ONLY full backup set **4006** with checksums and RESTORE VERIFYONLY WITH CHECKSUM PASS. All 22 artifact hashes match.
- Fresh postdeployment affected regression 147/147 tests across 17 suites PASS. Reused the earlier 147-test implementation baseline, 7 SQL syntax fragments, 30 synthetic predicate cases, two filtered index probes, seven existing lock schedules, runtime read projection probes, TypeScript, scoped ESLint and documentation baseline. Historical two ADR-26 tooling assertion failures remain separately documented.
- Enabled existing PRODUCT_FLOW_PRICE_WRITES_ENABLED=1 after final recovery and postdeployment regression; preserved all existing capability settings and explicit fixture mode. No additional database or Git delivery.

Actual commands and redacted results are recorded in ignored data/local/price-dep-01-execution-20261220.json, price-dep-01-live-20261220.json, price-dep-01-live-resume-20261220.json, price-dep-01-browser-20261220.json, price-dep-01-browser-resume-20261220.json, price-dep-01-browser-final-20261220.json and price-dep-01-final-recovery-20261220.json. The corresponding temporary Vitest source records are retained under data/local and removed from the ordinary test inventory. The affected regression used node node_modules/vitest/vitest.mjs run with the 17 Price, catalog, Category, Unit, compatibility, Product/Variant, authorization, receipt, grid, Product catalog and order suites listed in the preparation records. The executed SQL batch and backup commands are retained with the exact approval and evidence.

Next gate: Supplier API design owner decisions in [SUPPLIER-API-001](../../use-cases/SUPPLIER-API-001.md). Owner UAT deferred.
