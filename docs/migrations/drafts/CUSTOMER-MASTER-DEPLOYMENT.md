# CUSTOMER-MASTER-DEP-01 — Deployment preparation

Status December 24, 2026: UC-015 approved minimum slice implemented offline. Exact artifact-specific execution approval pending for ProductFlow_Dev only. No migration executed. Accepted dependency VARIANT-LIFECYCLE-DEP-02 audit 386 and final recovery 4019.

| Artifact                             | SHA-256                                                          |
| ------------------------------------ | ---------------------------------------------------------------- |
| CUSTOMER-MASTER-001.sql              | 210c93c64adbbc28c1c5d81a15617e04f2be3fa85be2dee259248ed19f6e4c42 |
| CUSTOMER-MASTER-001.manifest.json    | d50f10b48fc864268179d217cbaa3501e6997a6a3d620f174e4728fd8c322f7a |
| CUSTOMER-MASTER-001.owner-verify.sql | 8c1cdaffd5011ca557cc2da3cbf14c8930185e465e142e8194aec6f1c3cd2e55 |

## Approved preparation boundary

- Add `guarded.CreateCustomerMaster` (53) and `guarded.EditCustomerMaster` (54). Extend the existing receipt CHECK, rejection and read-reconciliation modules to the two new IDs while preserving their existing respective allowlists.
- Register three independent application permissions/actions, three Admin role 201 assignments and four REST bindings. Registry 74/85/103/54 → 77/88/106/58. Existing restricted runtime SELECT permissions already cover `dbo.customers`, `dbo.users` and `dbo.price_lists`. Grant exactly two object EXECUTEs to `ProductFlow_GuardedExecutor`. Restricted grant delta 129 → 131. No added roles, users, business columns, tables or indexes; 48 tables and 335 columns unchanged.
- Use canonical actual physical Customer columns and restrictive FK relationships. Existing normalized-mobile lookup and shared exclusive `guarded.LockBoundary` serialize master creation, edits and UC-005 registration/provisioning. `CustomerByMobile` protects legacy Iranian national and E.164 aliases. A linked account's mobile and status are not mutable here. Existing customer codes are immutable. Standalone creation generates the established PF request-bound code, identity, active status, zero debt/credit/offer defaults and existing group/price-list references. No deployment business rows are created or changed.
- Preserve 21 digests, including the 18 preceding lifecycle projections with the actual `dbo.product_categories` hierarchyid serialized via `ToString()`, Customers, PriceLists and Users. Protect all 24 predecessor module hashes, add two new modules and verify the four changed definitions. Existing linked mobile mismatches are preserved, not repaired.

## Mandatory execution and recovery

1. Obtain separate owner approval for the exact three hashes above. Verify all 48 prior migration pins plus the three new pins. Confirm owner/original `sa`, validated encrypted TCP, target ProductFlow_Dev, SQL Server 2022 compatibility 160, zero entry transactions and quiescence. Confirm audit 386/final recovery 4019, no existing Customer deployment, schema, trusted references, module hashes, current digests and exact restricted grant inventory. Stop if state differs. No SQLCMD Mode required.
2. Run primary CHECKDB. Create a fresh full COPY_ONLY CHECKSUM backup with backup-set ID greater than 4019, perform actual RESTORE VERIFYONLY WITH CHECKSUM and record its evidence. No additional database creation. Retain the approved rollback and destructive-restore approval safeguards.
3. Initialize the session context with the verified backup ID only after actual recovery verification. Use the same qualifying session for the complete formal PRE, migration and POST.

```sql
EXEC sys.sp_set_session_context N'CUSTOMER_MASTER_001_approved_manifest', N'd50f10b48fc864268179d217cbaa3501e6997a6a3d620f174e4728fd8c322f7a';
EXEC sys.sp_set_session_context N'CUSTOMER_MASTER_001_verified_backup_set_id', NULL;
EXEC sys.sp_set_session_context N'CUSTOMER_MASTER_001_backup_verified', 0;
EXEC sys.sp_set_session_context N'CUSTOMER_MASTER_001_phase', N'PRE';
```

4. Replace NULL and set the flag to 1 only after verified recovery. Execute the exact owner verifier PRE; require two passing grids and all 21 baseline digests. Execute the exact migration once. The serializable transaction checks the original grant and schema state, applies only the scoped registry/guarded procedure/receipt changes, verifies the complete delta and 21 digests, records the audit `customer-master.registryDeploy` and commits. Roll back any failed transaction; reconcile ambiguous outcomes against the audit before considering a retry.
5. Set phase to POST and execute the exact owner verifier. Require three passing grids, a single applied audit and 21 unchanged business digests. Reconcile all 131 exact grant records, module hashes, two new guarded EXECUTEs, existing runtime SELECT and absent direct DML, trusted receipt CHECK with zero differing values across signed SMALLINT and no actual Customer operation receipts. Verify final CHECKDB and full COPY_ONLY CHECKSUM backup actual VERIFYONLY, record IDs and retained evidence.
6. `PRODUCT_FLOW_CUSTOMER_MASTER_ENABLED=1` is gated on verified deployment and Delivery 1 restricted runtime integration. The current active application configuration has not been corrected or verified; no live application using `sa`. Actual SQL concurrency/rollback, guarded receipts, authorization and browser verification remain pending. Owner UAT deferred.

## Preparation evidence

Read-only direct owner diagnostics confirmed actual 12 Customer columns, five restrictive FKs, duplicate prevention surfaces, 17 Customers, five linked accounts (two legacy mobile mismatches), zero normalized duplicates, two existing group labels and two price lists. The exact Customer state serialization yielded 17 hashes. Read-only preparation SQL checked the exact existing 129 grants, 24 guarded module hashes, complete existing receipt allowlist and 21 baseline digests. The initial comparison exposed `sysname` nullability on non-text column metadata; the drafted nullable metadata projection was corrected before pinning and the targeted rerun passed. Neither the formal PRE verifier nor migration was executed. SQL Server 2022 ScriptDom parsed the two top-level scripts and four embedded procedure definitions (6/6 PASS). All 51 artifact hashes (48 predecessors and three new drafts) verified. Evidence retained under ignored `data/local/customer-master-*20261224.json` with corresponding read-only diagnostic source. Dedicated `feature/customer-master` targets `develop`.
