# UNIT-COMPAT-DEP-01 technical closure

**Technically closed December 20, 2026 on ProductFlow_Dev.** The owner approved the unchanged SQL, manifest and PRE/POST verifier on December 20, conditional upon Variant technical closure. Variant audit 216 and verified final checkpoint 3012 satisfied that condition. No new database or activation phase. Owner UAT deferred.

## Actual deployment and recovery

- All 16 pinned artifact hashes matched before/after execution and final recovery. Direct owner encrypted TCP and certificate validation, target, zero open transactions, security and quiescence passed.
- PRE 19/19 grids PASS (14 baseline checks, 12 module hashes, 38 grants, zero unexpected grants, trusted receipt CHECK zero differences). Primary CHECKDB PASS. Prebackup 3013 COPY_ONLY CHECKSUM VERIFYONLY PASS.
- Exact approved migration applied once, deployment audit 234 and seed pair audits 232/233, in the existing serializable transaction. Created dbo.unit_compatibilities with composite clustered PK, reverse-leading index, distinct-Unit CHECK and two enabled/trusted NO ACTION FKs; altered existing guarded.EditUnitMetadata and guarded.RemoveUnusedUnit to check both new ranges; added one existing-action GET endpoint and exact SELECT for existing ProductFlow_Runtime. No receipt ID, administrative procedure, user, role or write grant changes.
- POST 22/22 grids PASS. Tables 43, FKs 74, six incoming Unit FK columns, 53 permissions, 64 actions, 77 role-permissions, 31 endpoints, 38 existing guarded EXECUTE grants, 12 exact module hashes. Two exact seed rows, trusted constraints and original receipt allowlist pass. Primary CHECKDB PASS.
- All 12 original business-table counts and SHA-256 digests match PRE, immediate POST and final recovery. The table contains exactly (1,2) and (1,3); 11 g to kg conversions at factor 1000 and 11 g to pack at factor 250; zero precision conflicts. Both pairs are referenced and their owner-maintenance removal predicate must reject. No pair-maintenance artifact executed.
- Effective permissions verified with temporary EXECUTE AS USER ProductFlow_App followed by REVERT: SELECT 1, INSERT/UPDATE/DELETE 0; exact two pairs returned. No credential or role changes.

## Live and regression checks

34/34 live assertions PASS: authenticated read, directed filters, no reverse mapping, invalid/duplicate filters, anonymous/ungranted roles, mutation endpoints 405, real browser read-only grid, both new compatibility-only Unit precision/removal guards reject and label-only edits pass. Rollback-only synthetic Unit/pair fixtures left Unit, pair, receipt and audit counts unchanged. All synthetic sessions signed out and temporary review listener closed. Four rollback-only constraint probes returned expected errors (duplicate 2627, self/missing-base/missing-selling 547). Four SQL Server competing lock schedules (base/selling directions, Unit-first/pair-first) returned expected lock timeout 1222 and rolled back. Future Variant creation/conversion lock integration remains a next-slice prerequisite.

68/68 affected tests across five suites passed after compatibility deployment; previous Variant 99/99 regression and 58/58 live checks reused. Historical ADR-26 two documentation assertion failures unchanged and disclosed, frozen checksum comparisons passed.

Final primary CHECKDB PASS, final full COPY_ONLY CHECKSUM backup 3014 and RESTORE VERIFYONLY WITH CHECKSUM PASS. Final backup path `C:\Program Files\Microsoft SQL Server\MSSQL16.MYSQL\MSSQL\Backup\ProductFlow_Dev_UNITCOMPATDEP01_Final_dc476c28bd8843e3a64f898322a218d8.bak`. Original business parity, exact grants, pair usage and audit scope passed. Technical closure complete.

## Commands and evidence

- node node_modules/vitest/vitest.mjs run tests/unit/unit-compat-dep-01-execution.tmp.test.ts (1/1 PASS).
- node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3024 (temporary hidden listener, existing Product and Variant flags enabled for review, preview false).
- node node_modules/vitest/vitest.mjs run tests/unit/unit-compat-dep-01-live.tmp.test.ts (1/1 PASS; 34 assertions).
- node node_modules/vitest/vitest.mjs run tests/unit/unit-compat-dep-01-final-recovery.tmp.test.ts (1/1 PASS; permission, actual locking, rollback constraints, business parity, integrity, final backup).
- node node_modules/vitest/vitest.mjs run tests/unit/unit-compatibility.test.ts tests/unit/unit-management.test.ts tests/unit/product-variant-management.test.ts tests/unit/catalog-management-read.test.ts tests/unit/server-data-grid-refresh.test.ts (68/68 PASS).

Redacted evidence and exact command logs under ignored data/local: unit-compat-dep-01-execution-20261220.json, unit-compat-dep-01-live-20261220.json, unit-compat-dep-01-final-recovery-20261220.json, corresponding retained test sources. Temporary test entry files removed. Variant metadata existing flag enabled after final recovery; preview true preserved. No Git delivery.
