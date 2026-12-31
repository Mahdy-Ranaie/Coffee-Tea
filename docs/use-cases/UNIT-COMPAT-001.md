# UNIT-COMPAT-001 - Reference-safe Unit compatibility maintenance

Status: owner approved the initial directed mapping and owner-controlled SQL maintenance authority on December 19, 2026. Read-only retrieval and the migration package are deployed and verified live. The owner also approved the minimum table-level SELECT to the existing restricted runtime role. Exact execution approval was granted December 20, 2026. Variant and Unit compatibility technically closed on December 20. Owner UAT deferred.

## Authority and data contract

- The owner approves explicit directed pairs of existing positive Unit IDs. The approved initial and subsequent maintenance mechanism is a narrowly scoped, reviewed owner SQL artifact on ProductFlow_Dev, with explicit pair-level before/after state and audit. Each addition or removal requires separate approval of its exact payload and execution artifact. No application role receives compatibility write authority. The application may retrieve pairs through its approved read contract. The management view is read-only. No composite-pair operation receipt contract is introduced.
- The approved table is dbo.unit_compatibilities(base_unit_id INT NOT NULL, selling_unit_id INT NOT NULL). A unique primary key (base_unit_id, selling_unit_id), an index (selling_unit_id, base_unit_id), two enabled and trusted NO ACTION FKs to dbo.units(id), and a trusted CHECK (base_unit_id <> selling_unit_id) establish an immutable directed pair. Reversing direction requires a separate pair. Same-Unit compatibility is implicit at factor 1. Factors remain Variant-specific; a pair conveys permission to convert, with the approved precision rule enforced per conversion.
- An insertion requires both existing Units, distinct IDs and an absent pair. Removal requires the exact existing pair and an unused-reference proof. Neither operation changes Unit precision, Variant units, prices, allocations, inventory or orders. An existing pair cannot be edited in place. Owner-approved mappings must include every current nonbase conversion intended to remain supported; reconcile unknown, incompatible and precision-conflicting legacy rows explicitly. Preserve all legacy values while the reconciliation is pending.

## Atomic reference contract

Before deploying either incoming FK, extend both guarded.EditUnitMetadata precision-change and guarded.RemoveUnusedUnit reference predicates to include both new indexed Unit ranges. Include the table, guard extensions, exact full six-FK classification, relevant module hashes, grants, constraint verification and initial approved pair inserts in one separately approved transaction. Existing label-only Unit edits remain available.

For every pair addition/removal and eventual Variant create/conversion command, apply the shared guarded authorization boundary and SERIALIZABLE isolation. Acquire the involved dbo.units primary keys in increasing numeric ID order with retained update/exclusive locks. Acquire the compatibility pair key/range and dependent Variant and conversion ranges in a consistent order. Unit removal/precision change holds its Unit primary key before checking each of the six indexed reference ranges. This prevents a concurrent committed pair from appearing between a Unit reference check and its mutation.

Pair removal must reject when any current Variant, including an inactive one, has the base Unit and the selling Unit relation in the requested direction. Under the retained Unit locks, check the indexed product_variants(base_unit_id) range and matching variant_units(variant_id, unit_id) keys using held update/range locks. Existing orders, price, inventory, movement and allocation references retain their associated Variant units under VARIANT-API-D03. A legacy historical reference whose current mapping is missing requires explicit owner reconciliation before the pair can be removed. No cascade, bulk delete/reinsert or historical rewrite is permitted. Addition and removal each record the exact pair, owner approval reference and applied audit in the same transaction. Stop and reconcile on conflict or ambiguous outcome.

Variant creation and conversion updates must check the same directed pair keys while retaining the Unit locks and the complete current Variant/conversion snapshot. Require a unique selling set of at most 100 entries, exactly one base relation with factor 1 and integer factors 1 through 2147483647 divisible by 10^max(0,selling.maxDecimals-base.maxDecimals). A priced Unit cannot be removed or have its factor changed. Any price freezes the base Unit. Existing order revisions, inventory batches, allocations or movements freeze the entire conversion set. Preserve unchanged conversion row IDs. Until the compatibility package and these guards are technically verified, the corresponding routes/actions and flags are unavailable.

## Verification and release

- Inventory every existing nonbase pair and factor/precision conflict on ProductFlow_Dev using read-only queries before owner mapping review. Confirm the current four Unit FK classes and the two proposed indexed ranges. Review the approved seed manifest, exact hashes, pre/post module hashes and permissions. No compatibility state is derived from titles, fixture maps or price data.
- Apply DB-SIMPLIFY-002 recovery and exact artifact approval on ProductFlow_Dev. Verify both transaction orders of pair insertion versus Unit precision change and removal, including blocking, rollback and FK rejection. Verify both orders of pair removal versus Variant creation/conversion and archived Variant use. Exercise duplicates, invalid directions, unknown Units, bound precision, priced and historical references, competing state and audit/rollback. Reuse Unit engine-level evidence for the existing four ranges and add focused checks for the new ranges and pair-specific races.
- Require the complete authoritative stock and nonterminal-order locking contract before Product/Variant archive/restore. Product archive also requires approved deleted_at/deleted_by provenance schema and legacy-inactive reconciliation. Variant restore additionally requires active parent Product and validated compatibility. Owner UAT stays deferred.

## Owner-approved mapping and maintenance decisions

The current ProductFlow_Dev inventory confirms four existing enabled and trusted restrictive incoming Unit FKs with leading indexes. The compatibility table does not yet exist. All 12 current Variants and 34 selling relations reconcile, including 22 nonbase relations. The maximum existing selling set contains three entries. No duplicate relation, missing base relation, invalid factor/precision, price/order mapping omission or order-snapshot factor mismatch was found.

| Unit ID | Exact code | Label      | Quantity precision |
| ------: | ---------- | ---------- | -----------------: |
|       1 | g          | g          |                  0 |
|       2 | kg         | kg         |                  3 |
|       3 | pack       | 250 g pack |                  0 |
|       4 | piece      | piece      |                  0 |

| Approved directed pair       | Existing conversion references | Observed factor | Price references | Order item references | Precision conflicts |
| ---------------------------- | -----------------------------: | --------------: | ---------------: | --------------------: | ------------------: |
| Base g (1), selling kg (2)   |                             11 |            1000 |               23 |                    17 |                   0 |
| Base g (1), selling pack (3) |                             11 |             250 |               22 |                     0 |                   0 |

The owner approved exactly the observed initial mapping (1,2) and (1,3). Current use prevents removal of either pair. Reverse and additional pairs require explicit owner approval. Same-Unit selling relations remain implicitly supported at factor 1, with no stored self-pair. No permitted conversion is inferred from Unit labels.

The owner approved the direct SQL maintenance model. Each addition or removal requires its own reviewed exact SQL artifact and manifest approval, serializable guarded transaction, exact pair and audit reconciliation. The app exposes only a bounded read-only management grid. The owner prohibited application write endpoints, write permissions, mutation UI and a composite-pair receipt contract. Physical removal of an unused immutable pair is the existing contract. The two-column relation has no deactivation state.

During preparation, the VARIANT-DEP-01 metadata package awaited execution approval. Its pinned predecessor expects 42 business tables, 72 foreign keys and the existing Unit edit/remove module hashes. Deploying compatibility first would invalidate those prerequisites. The approved deployment sequence completed Variant metadata technical closure before compatibility deployment, preserving the approved artifact bytes. Independent compatibility preparation is complete within the approved mapping and authority. If the owner selects the alternate sequence, prepare an independently approved Variant successor against the resulting physical baseline.

### Read-only evidence

- [UNIT-COMPAT-001.owner-inventory.sql](../migrations/drafts/UNIT-COMPAT-001.owner-inventory.sql) SHA-256 `76a9f2299c2848a76c8f9957bd50d15151389e090a752335da922809c73f51d8`.
- SQL Server 2022 ScriptDom syntax parsing and one targeted read-only primary inventory test passed, producing ten result grids. Redacted evidence is retained in ignored `data/local/unit-compat-001-owner-inventory-20261219.json`.
- All thirteen previously pinned Category, Unit, Product and Variant SQL, manifest and verification artifact hashes matched the recorded values. Existing Product technical closure regression evidence is reused under OPT-001 and OPT-002.

No compatibility migration, registry or permission change, seed insertion or application write has been executed. Owner UAT remains deferred.

## Simplified implementation and physical scope

One additive table uses the approved composite PK (base_unit_id, selling_unit_id), its clustered base-leading index, a single reverse index, distinct-ID CHECK and two trusted NO ACTION Unit FKs. Both existing Unit guarded procedures are extended in the same transaction before the new foreign keys are introduced. The exact two approved seed rows are inserted atomically and each pair receives a redacted audit under the owner approval. The existing catalog.management.read action receives one GET endpoint binding. There are no new application roles, write grants, guarded receipt IDs, custom compatibility administration procedures or separate SQL activation. The migration is staged against the unchanged Variant POST manifest (42 business tables, 72 FKs, 38 grants and 12 guarded module hashes). Expected compatibility POST is 43 business tables, 74 FKs with six incoming Unit FK columns, 53 permissions, 64 actions, 77 role-permissions, 31 endpoints and 38 guarded EXECUTE grants. The prior receipt CHECK and GWP-024/025 modules are preserved.

The read-only Unit compatibility grid appears in live Unit management when the existing shared server-side runtime connection has table metadata and SELECT access. It uses the current staff/catalog read prerequisite, strict allowlisted searching and Unit filters, stable composite row key and tie breakers, the shared page/count query and targeted Unit metadata query refresh. The static REST endpoint supports GET only. Owners can refresh the grid after a separately approved SQL change. The read adapter uses the existing parameterized Prisma SQL query surface, so it does not introduce a generated Prisma model or require a change to the frozen DB-001 identity inventory in this preparation. No development flag or SQL activation phase is introduced.

The current restricted ProductFlow_Runtime role has an individual SELECT on dbo.units and no schema-wide or database-level read grant. ProductFlow_App belongs to that role. The new table therefore has no automatic restricted-runtime SELECT access. On December 19, 2026 the owner authorized exactly `GRANT SELECT ON OBJECT::dbo.unit_compatibilities TO [ProductFlow_Runtime];` within the initial migration transaction. The amended manifest and PRE/POST verifier check the existing membership and Unit read grant and require exactly this new object grant after execution. No new role, user or write permission is introduced. The read-only UI becomes available once the reviewed migration and read contract pass live verification. No owner credential or connection setting was exposed or changed by the implementation.

### Exact conditional package for separate approval

| Artifact                                                                                                            | SHA-256                                                            | Scope                                                                 |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| [UNIT-COMPAT-001.sql](../migrations/drafts/UNIT-COMPAT-001.sql)                                                     | `14ed69277c35387da5f314df3660ae6a41e526ba9c6964ef43bc4b8ba7c6452d` | Initial schema, Unit guards, two seed pairs, read endpoint and SELECT |
| [UNIT-COMPAT-001.manifest.json](../migrations/drafts/UNIT-COMPAT-001.manifest.json)                                 | `9f632aef7149dbdfd1ccb5f2905e51de2071a1545aaae5650703689453010980` | Exact reviewed manifest                                               |
| [UNIT-COMPAT-001.owner-verify.sql](../migrations/drafts/UNIT-COMPAT-001.owner-verify.sql)                           | `5c92ccc3d071fea2fa531c4bab4ae91ebb8dd9416a6fb5fdb784facb132a21d2` | Single PRE/POST read-only verifier                                    |
| [UNIT-COMPAT-001.owner-inventory.sql](../migrations/drafts/UNIT-COMPAT-001.owner-inventory.sql)                     | `76a9f2299c2848a76c8f9957bd50d15151389e090a752335da922809c73f51d8` | Read-only current inventory                                           |
| [UNIT-COMPAT-001.pair-maintenance.template.sql](../migrations/drafts/UNIT-COMPAT-001.pair-maintenance.template.sql) | `9500ef9c7a6476dd9ac25c4c9d48ff08d6a44169f2a3ce7e160fcf9f821bf4d5` | Future owner maintenance template; unset inputs stop execution        |

The pair-maintenance template is deliberately non-executable with unset inputs. For each future owner-approved pair addition/removal, prepare an exact artifact with the operation, pair, expected presence, approved manifest and current verified Unit module hashes, then obtain explicit execution approval. It retains the existing shared guarded serializable authorization boundary, ascending Unit key locks and indexed pair range. Duplicate/self/missing pair checks, current Variant, price and order references, precision checks and before/after audit happen within the same transaction. The two current seed pairs cannot be removed while their conversions remain. No application write endpoints or receipt contract are introduced.

### Deployment and recovery runbook

1. Obtain closure of VARIANT-DEP-01 before execution, using its pinned reviewed package. Recheck the new artifact hashes and approved mapping. If the owner selects the alternate sequence, prepare an independently approved Variant successor. No predecessor migration is implicitly authorized.
2. Quiesce relevant writers and use the established encrypted TCP direct sa SQL Authentication session on c23018\MYSQL / ProductFlow_Dev with certificate validation. Execute ordinary SSMS T-SQL, without SQLCMD Mode. Capture actual current PRE evidence, applicable primary integrity PASS and a fresh full COPY_ONLY, CHECKSUM backup. Run RESTORE VERIFYONLY WITH CHECKSUM and record its actual backup-set ID later than Variant final recovery. Verify all mandatory gates.
3. In the same qualifying session after exact owner approval, set the context below using the actual verified ID. The unset example stops.

```sql
USE [ProductFlow_Dev];
DECLARE @verified_backup_set_id int=NULL;
IF @verified_backup_set_id IS NULL THROW 51961,'Supply the current verified backup-set ID.',1;
EXEC sys.sp_set_session_context N'UNIT_COMPAT_001_approved_manifest',N'9f632aef7149dbdfd1ccb5f2905e51de2071a1545aaae5650703689453010980';
EXEC sys.sp_set_session_context N'UNIT_COMPAT_001_verified_backup_set_id',@verified_backup_set_id;
EXEC sys.sp_set_session_context N'UNIT_COMPAT_001_backup_verified',1;
EXEC sys.sp_set_session_context N'UNIT_COMPAT_001_verification_phase',N'PRE';
```

4. Run UNIT-COMPAT-001.owner-verify.sql PRE. Require all baseline, module hash, grant, receipt constraint and existing conversion conditions, and capture business counts and digests. Execute the complete exact approved migration batch once in the same session. Its serializable guarded TRY/CATCH rolls back on failure. Reconcile any ambiguous outcome before retry.
5. Set UNIT_COMPAT_001_verification_phase to POST and run the same verifier. Require exact two pair rows and two seed audits, trusted CHECK and six Unit FKs with indexes, exact Unit guard modules, the one existing-action endpoint, unchanged receipt allowlist and existing grants, exactly one approved table SELECT, and unchanged original conversion, price, stock and order digests. Verify applicable primary integrity, perform approved targeted technical tests and final verified backup prior to declaring closure. If restricted-runtime SELECT remains unavailable, keep the application read verification blocked. Owner UAT remains deferred.

### Verification evidence

- Read-only current inventory returned ten grids, 22 nonbase conversion references, zero factor, precision, base relation, duplicate, price/order mapping or snapshot-factor conflicts. Existing four Unit FKs are trusted and indexed. All thirteen historical pinned Category, Unit, Product and Variant SQL/manifest/verifier hashes match.
- SQL Server 2022 ScriptDom parsed the initial migration and both nested Unit module batches, the common verifier and its nested read-only batch, the inventory and the future pair maintenance template. The PRE verifier was also executed read-only on the current primary. All 19 grids returned. Existing conversion/history and Unit FK checks passed. The five expected baseline differences, three Variant module differences, one missing Variant grant and one missing SMALLINT receipt ID are attributable to the recorded pending Variant metadata deployment. No unexpected direct or broad grants. Final actual PRE is pending the required predecessor.
- 85/85 tests across eight focused suites passed, including compatibility read route and authorization, strict paging/filters, composite row keys, read-only UI/error recovery, complete pinned predecessor/module bindings, exact seed mappings, the two guard ranges and offline deterministic concurrent pair/Unit and reference/removal schedules. These synthetic concurrency schedules and static SQL checks do not substitute for engine-level checks after execution approval.
- TypeScript, focused ESLint and Prisma schema validation passed. The canonical Prisma baseline is retained because the new persistence uses reviewed SQL and the existing raw Prisma projection. No migration, live compatibility write, read grant, database creation or Git delivery operation ran.

Commands executed: SQL Server 2022 TSql160Parser for the five SQL batches/scripts; node node_modules/vitest/vitest.mjs run tests/unit/unit-compat-owner-inventory.tmp.test.ts; node node_modules/vitest/vitest.mjs run tests/unit/unit-compat-runtime-read.tmp.test.ts; node node_modules/vitest/vitest.mjs run tests/unit/unit-compat-staged-pre.tmp.test.ts (temporary read-only diagnostics removed); node node_modules/vitest/vitest.mjs run tests/unit/unit-compatibility.test.ts tests/unit/unit-management.test.ts tests/unit/category-management.test.ts tests/unit/product-variant-management.test.ts tests/unit/catalog-management-read.test.ts tests/unit/catalog-management-preview.test.ts tests/unit/authorization-registry.test.ts tests/unit/server-data-grid-refresh.test.ts; node node_modules/typescript/bin/tsc --noEmit; node node_modules/prisma/build/index.js validate --schema docs/database/schema.prisma; focused ESLint on all changed TypeScript source and compatibility test files.

Redacted primary evidence: data/local/unit-compat-001-owner-inventory-20261219.json, data/local/unit-compat-001-runtime-read-baseline-20261219.json, data/local/unit-compat-001-staged-pre-20261219.json.

Historical approval gate: separate Variant closure and exact compatibility execution approval were required. Both were completed December 20, 2026.

Additional baseline validation: the two frozen DB-001 relational-key tests passed, as did Prisma schema validation after retaining the current canonical model. The combined historical ADR-26 tooling check had 7/9 PASS across both suites; two existing assertions expected 25 procedure contracts versus the currently documented 28 and an earlier frozen QA scenario hash. These precede and are outside the compatibility changes. No previously completed deployment review or historical artifact was reopened.

### Changed-file inventory and final checks

Read contracts / source:

- src/application/dto/unit-compatibility.ts
- src/application/validation/unit-compatibility.ts
- src/application/interfaces/catalog-management-reader.ts
- src/infrastructure/persistence/repositories/sql-server/catalog-management-reader.ts
- src/server/catalog/management-http.ts
- src/app/api/v1/staff/catalog/management/unit-compatibilities/route.ts
- src/features/catalog/catalog-management-api.ts
- src/features/catalog/catalog-preview-messages.ts
- src/features/catalog/unit-compatibility-grid.tsx
- src/features/catalog/catalog-preview-provider.tsx
- src/app/(staff)/staff/catalog/units/page.tsx
- tests/unit/unit-compatibility.test.ts

SQL artifacts: the five hashed files in the exact conditional package table above. The existing Prisma model and all thirteen pinned migration artifacts are preserved. No new environment flag or SQL administration mechanism is required.

Tracking: PROJECT-INDEX.json, docs/APPROVAL-INDEX.json, docs/USE-CASE-INDEX.json, docs/TEST-INDEX.json, docs/PROJECT-STATUS-EVIDENCE.json, docs/PROJECT-STATUS.md, docs/DEVELOPMENT-REPORT-INDEX.json, docs/DEVELOPMENT-EFFICIENCY.md, docs/FAKE-DATA-TRACKING.md, docs/use-cases/UNIT-API-001.md and this specification.

Completed final quality checks: project/index validation (16 technical entries, 33 business use cases), five project-status tests, npm run docs:code:check, 120 QA task references, all 16 OPT-001 references and generated development efficiency report, scoped lint, TypeScript, 85 focused regression tests in eight suites, 17 targeted compatibility tests after the final template and grant assertions. Prisma schema validation and both frozen relational-key tests passed. Seven SQL batches across four SQL scripts parsed, all thirteen historical artifact hashes and new indexed hashes matched. The two historical ADR-26 tooling failures are retained and explicitly reported above. No compatibility migration was executed and no runtime credential or permission changed.

## Runtime read authorization and final dependency check ? December 19, 2026

December 19, 2026: owner approved the single object-level SELECT on dbo.unit_compatibilities to existing ProductFlow_Runtime. Final SQL, manifest and PRE/POST verifier contain the exact permission, verify existing ProductFlow_App role membership and dbo.units SELECT, and preserve existing grants and receipt allowlist. Targeted read-only dependency test 1/1 PASS: Product audit 191 applied, Variant audit and metadata procedure absent, compatibility table absent, role membership and current Unit read present. Focused compatibility tests 17/17 PASS; SQL Server 2022 syntax parsing passed for five outer/nested batches. All thirteen predecessor artifact pins matched. Historical ADR-26 tooling 5/7 PASS; the two failures compare 28 documented procedures against the original 25 and the current QA scenario text hash against the historical hash. The extra three documented contracts are GWP-031 through GWP-033 from the previously deployed Unit work; the scenario text change is the earlier QA2-40 owner acceptance note. These existing assertions precede this slice, and the historical pinned checksum comparisons pass. No database changes, migrations or Git delivery executed. Final compatibility PRE and POST remain pending predecessor closure and artifact-specific approval.

The previous prepared-only migration, manifest and verifier hashes `d0229359c6fe581978a487da6d4d9ab24b0843a612fcf8337f7a59e455d97c58`, `9f97d4426952b370b29b9bef332235239c98a4f9b731860b908effe4fed31912`, `146c91e0ce076c1d55f348ea5d7194918fe8125b824b2658efb39d6ad931508c` are superseded by the current package above. The existing inventory and pair maintenance template hashes remain unchanged. The prior staged PRE evidence remains valid for the observed conversion and reference conditions; final PRE must be run after Variant technical closure. The newly approved table grant is atomic with schema, guard and audit changes.

Commands: `node node_modules/vitest/vitest.mjs run tests/unit/unit-compat-dependency.tmp.test.ts` (temporary read-only diagnostic removed), `node node_modules/vitest/vitest.mjs run tests/unit/unit-compatibility.test.ts`, `node --test scripts/check-adr26-package.test.cjs` (exit 1, two historical assertion failures), SQL Server 2022 TSql160Parser for the amended migration and verifier, and SHA-256 comparisons. Redacted dependency evidence: `data/local/unit-compat-001-dependency-20261219.json`.

Final package quality checks passed: focused ESLint, TypeScript, project index validation (16 technical entries and 33 use cases), five project-status tests, TypeDoc, all 120 QA references and all 16 OPT-001 references. Independent historical ADR-26 and DB-EXEC checksum checks matched 6/6 and 7/7 respectively. The two historical documentation assertions remain failed; final Variant and compatibility deployment-specific PRE gates still require live execution in the approved order.

## December 20 sequential approval checkpoint (historical)

The owner approved both exact Variant and Unit compatibility packages in sequence. Variant audit 216 applied and immediate POST and live verification passed. Recovery was temporarily blocked by the three SSMS sessions. The owner authorized their disconnection and the closure below supersedes that checkpoint.

## Final technical closure

December 20, 2026: owner authorized disconnecting exact sleeping SSMS SPIDs 58, 63, 66 after checking identity, target, client, zero transactions and no active requests. All three matched and were disconnected. Variant final recovery PASS, audit 216, pre/final backups 3011/3012 VERIFYONLY PASS; original 12 business digests match and 14 receipts/audits reconcile. Variant technically closed; 58 live and 99 regression checks reused. UNIT-COMPAT-DEP-01 applied audit 234, seed audits 232/233, pre/final backups 3013/3014 VERIFYONLY PASS; PRE 19/19 and POST 22/22 grids PASS, CHECKDB before/after/final PASS, all 16 exact pins match, 34/34 live checks and 68/68 affected regression tests PASS. Four negative constraint probes, four actual SQL lock-contention schedules and rollback-only guarded precision/removal on both new FK ranges PASS. Effective ProductFlow_App SELECT=1, INSERT/UPDATE/DELETE=0. Exactly 11 g to kg factor 1000 and 11 g to pack factor 250, zero precision conflicts, all original 12 digests match. Both packages technically closed. Historical ADR-26 failures retained, prior verification reused. Owner UAT deferred. See [technical closure](../migrations/drafts/UNIT-COMPAT-DEP-01-TECHNICAL-CLOSURE.md). The present directed pair data and restricted runtime read are verified; all future pair changes require individual exact artifact approval.
