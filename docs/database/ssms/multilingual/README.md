# MULTILINGUAL-001 isolated execution package

> **DB-SIMPLIFY-002:** Prior isolated and restore-rehearsal execution records and pinned artifacts are historical evidence. Active development migration preflight, execution, reconciliation and verification use ProductFlow_Dev alone with the [current recovery and approval safeguards](../../../master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy).

The owner approved rehearsal on `ProductFlow_Dev_ADR26_Isolated` on `c23018\MYSQL`. The migration requires a direct sysadmin owner session over approved local Shared Memory or encrypted TCP with certificate validation, exact target binding and three completed original history rows with approved checksums.

## ML-D04 proposed order

1. Capture the database and application baseline.
2. Prepare the fourth additive migration across the 12 approved tables.
3. Update Prisma mappings and verification scripts.
4. Implement bilingual search, display, normalization and applicable UI synchronization.
5. Prepare authorized title-editing contracts and translation mappings.
6. Run focused offline tests.
7. Obtain separate approval for an isolated SQL Server migration rehearsal.
8. Verify isolated schema, data integrity, search, sorting and application behavior.
9. Review proposed Persian and English title values.
10. Obtain separate primary migration and data-population approvals.
11. Execute approved deployment operations.
12. Verify existing data preservation, bilingual titles and affected UI.
13. Synchronize canonical documentation and execute separately approved GitHub delivery.

The owner approved the complete revised sequence and isolated schema rehearsal. Primary deployment, title population, permission changes and guarded procedure deployment retain their separate gates.

## Isolated rehearsal procedure

1. Keep application routes quiesced and the title setting disabled. Verify the three prior manifests and this [package manifest](CHECKSUMS.json). Record the baseline table and row counts, business data comparisons and effective grants. Verify a fresh isolated database backup and restore rehearsal before deployment.
2. In SSMS SQLCMD mode, from the repository root, run `01-deploy-isolated.sql`. The migration requires both candidate columns to be absent on all 12 target tables and commits all additions together.
3. Run `02-verify-isolated.sql` before reconciling migration history. Compare the post-deploy counts, business data and effective grants against the recorded baseline. Verify runtime SELECT access for the ten existing readable tables, verify denied access to persisted menus, and preserve the original 25 guarded entry-point grants. Reuse existing restricted connection and QA-002 evidence.
4. With separate history-reconciliation approval, use the existing Prisma 7.8.0 execution configuration to mark the verified migration applied. Verify all four completed history rows, checksums and up-to-date status.
5. Enable `PRODUCT_FLOW_MULTILINGUAL_TITLES=1` for the verified target only. Test localized ordering, ID tie-breaks, literal search, access boundaries and legacy fallback. Use literal title samples for read-only SQL tests. Populating records requires its own approval.

On failure, keep the setting disabled and verify actual column and transaction state before any retry. The migration rolls back its transaction on a statement error. For an application rollback after successful deployment, disable the setting and restart on legacy-label reads while retaining the nullable columns and reconciled migration history. Destructive restoration or column removal requires separate approval.
