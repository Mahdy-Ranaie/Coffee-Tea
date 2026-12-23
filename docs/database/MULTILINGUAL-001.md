# MULTILINGUAL-001 — Bilingual display titles

> DB-SIMPLIFY-002 governs future primary deployment and verification. Retain earlier isolated and rehearsal records as historical evidence. [Current development recovery policy](../master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy).

> **Historical execution record.** DB-SIMPLIFY-001 retired the isolated development workflow on December 8, 2026. Preserve the approvals, commands, results and pinned files below as evidence. Active development and explicitly authorized functional testing use ProductFlow_Dev. Deployment requires separate approval and a verified target-bound package and recovery checkpoint.

The owner approved 24 nullable `NVARCHAR(160)` columns for the 12 tables listed in the [physical inventory](ENTITY-INVENTORY.json). Prisma exposes them as `titleFa` and `titleEn`. The fourth migration preserves the three applied migrations and their checksums, the 42 application tables, 73 foreign keys and guarded procedure contracts. It adds no defaults or translations.

Persian resolves FA, then EN, then the existing label. English and Arabic resolve EN, then FA, then the existing label. SQL Server and TypeScript treat titles containing only ECMAScript whitespace as absent. Search supports both stored titles and preserves previous search fields. ML-D02 folds Arabic Yeh and Kaf to the Persian forms for title search. Digit folding, diacritic removal, Tatweel removal and zero-width non-joiner changes remain separate proposals. Existing business IDs, codes, translations, menu label keys and historical snapshots retain their existing meaning.

Use the same nullable FA/EN title convention for future named tables, including product attributes and attribute values, when those tables receive their own schema approval. Persisted menu access remains under NAV-001. A future translation write workflow requires separate approval for ownership, permissions and audit.

All applicable future management forms must support independent Persian and English display titles using the approved normalization, fallback and authorization contracts. Apply this to eligible fields in NAV-001, RBAC-002, UC-008, UC-009, UC-015 and subsequent workflows. Preserve original labels, stable codes, identifiers and personal names. Each new table or write operation retains its schema and access approval gates.

## Verification state

The exact ML-D01 collations `Latin1_General_100_CI_AS_SC`, `Persian_100_CI_AS` and `Arabic_100_CI_AS` passed read-only availability and ordering checks on the approved instance. The allowlist supplies fixed expression literals. Stable keys keep their existing collations. Default search ranks Persian exact, prefix and partial matches before their English equivalents, then uses the existing display order and a stable ID tie-breaker. Read-only SQL also passed representative whitespace, lowercase and Yeh/Kaf checks.

ML-D02 applies trim and lowercase to new title inputs, validates the normalized length, preserves stored Yeh/Kaf spelling and maps whitespace-only input to NULL. Omission preserves a value. Alef variants and the other proposed normalizations remain outside scope.

ML-D03 and the proposed ML-D04 sequence are recorded in the [data preparation package](MULTILINGUAL-DATA-001.md) and [isolated package](ssms/multilingual/README.md). Live deployment and activation of new write paths remain gated separately.

SQL Server 2022 ScriptDom parsed the migration and both isolated scripts offline. The three prior manifests matched all 15 existing artifact hashes. Restricted Prisma tests for the catalog, administration and profile passed with title reads disabled on the current primary schema. Title-enabled integration remains an isolated deployment acceptance check. All 60 QA-002 outcomes retain their prior evidence.

## Isolated rehearsal checkpoint

The owner approved the revised ML-D01 through ML-D04 decisions and isolated schema rehearsal. Certificate-validated read-only TCP confirmed the exact isolated target, 42 application tables, 73 foreign keys, three completed history rows with matching checksums and zero title columns. All 18 package and prior artifact hashes matched.

The available Windows session had sysadmin authority and returned false for `ORIGINAL_LOGIN() = SUSER_SNAME()`. No isolated full backup was visible in the backup history query. The approved sequence requires a verified fresh backup and separate restore rehearsal before the migration. Deployment stopped before DDL. Title-enabled integration and post-deployment data and permission comparisons remain pending. [Proposed bilingual values](MULTILINGUAL-DATA-001.md)

The follow-up read-only check still showed zero title columns, zero checksummed isolated full backups and zero separate ML001 restores. The owner-approved UTF-8 mapping repair and offline role-write implementation do not change this deployment gate.

On December 6, 2026, the certificate-validated TCP retry timed out and the local `MSSQL$MYSQL` service reported `Stopped`. No newer recovery evidence was verified. Resume from the isolated backup, separate restore with distinct file paths, and integrity gate after the instance is available. Retry the pending live comparison of the 132 mapping rows before running the approved isolated deployment and verification scripts. Compare original values, relationships, grants and the three existing migration history rows against the verified baseline. Keep title reads disabled until the documented verification and approval gates are met. [Isolated execution order](ssms/multilingual/README.md)

On the next check, certificate-validated encrypted TCP reached `c23018\MYSQL` and `ProductFlow_Dev_ADR26_Isolated`. The baseline still had 42 application tables, 73 foreign keys, three completed history rows with approved checksums and zero title columns. The Windows sessions over TCP and local Shared Memory had sysadmin authority and no open transaction, but both failed `SUSER_SNAME() = ORIGINAL_LOGIN()`. SQL Server recorded no isolated full backup or separate restore. The live mapping comparison passed for all 132 rows, with exact matches on IDs, available codes and original values, and no missing or unmapped rows. `menus` remained empty. A qualifying owner session and verified recovery checkpoint remain required before deployment.

## Isolated deployment verified

On December 6, 2026, the owner applied the fourth migration from a direct Shared Memory owner session. SQL Server recorded checksummed copy-only full backup set `1003` and restore `2002` to `ProductFlow_Dev_ML001_8686E501C63A46C6B2DFFA7AF830D3C9`. The restored database is online with separate data and log paths. `RESTORE VERIFYONLY` validated file 1 with checksums, and the rehearsal's last successful `DBCC CHECKDB` followed the restore. Backup file `C:\Program Files\Microsoft SQL Server\MSSQL16.MYSQL\MSSQL\Backup\ProductFlow_Dev_ADR26_Isolated_ML001_8686E501C63A46C6B2DFFA7AF830D3C9.bak` remains the pre-deployment recovery checkpoint.

Focused read-only comparisons over certificate-validated TCP matched all 1,244 original rows across 42 application tables and the Prisma history table. Original column metadata, all 73 foreign-key definitions and column mappings, database principals, role memberships, grants and SQL module definitions matched the rehearsal. The delivered verifier confirmed 24 nullable `NVARCHAR(160)` title columns with only NULL values and 25 individual guarded `EXECUTE` grants. All three original migration history rows were complete with approved checksums and no rollback. The fourth local migration checksum matched the manifest.

Title-enabled application verification remains pending under the documented activation sequence. Fourth history registration, GWP-018/019 deployment and title population each require separate execution approval. [Approval package](MULTILINGUAL-DATA-001.md#isolated-execution-approvals)

## Legacy-schema query compatibility

The order editor's category and pricing queries previously passed `titleFa: false` and `titleEn: false` to Prisma. A stale client could reject those field names even with false values. The repositories now omit both keys when title reads are disabled and retain explicit projections on related models. Prisma schema validation and generated client metadata confirmed the 12 bilingual models on version 7.8.0. No regeneration was needed.

The focused primary read-only test passed for order editor categories, customer groups, catalog filtering and pagination, and pricing hydration. After restarting development on port 3000 with both multilingual flags disabled, the homepage, catalog and public catalog API returned HTTP 200. The order editor redirected an unauthenticated request to login and the staff catalog API returned HTTP 401. The isolated runtime login returned `ELOGIN` during the optional compatibility run. Authenticated browser rendering and isolated runtime acceptance therefore remain unverified in this correction.

## Scoped refactoring review

The review found two original instances of the boolean field selection pattern. The order category lookup supplied the two keys directly. The pricing context reused them for product, nested category, variant and unit projections. Both now share a typed projection that omits the keys for legacy reads. Reviewed the related Prisma selections, raw SQL catalog, authorization, provisioning and profile queries, locale configuration, DTOs and service boundaries. The reviewed related model projections are explicit. The raw SQL queries include title columns only when enabled.

The generated-client regression checks Prisma 7.8.0 and all 24 nullable mappings on the 12 approved models. The installed client passed. Use `npm run db:generate` and restart the development server if the generated client diverges after a schema update. The two-mode regressions checked omitted fields, localized results and fallback, stable identifiers and pagination, and parameterized title search. The 18 focused tests and one restricted read-only primary SQL test passed. The previous isolated runtime `ELOGIN` and authenticated application verification remain open. No open code refactors were identified in the reviewed scope.

The final process check found one Next.js worker from this checkout on loopback port 3000 and no duplicate on port 3001. Clean Chrome loaded `/catalog` and the public catalog API with HTTP 200, rendered House Coffee, and returned 10 items on the first API page. The order editor redirected to login and the unauthenticated staff catalog API returned 401. The browser check blocked non-read requests and captured no page errors or server 5xx responses.

Read-only queries over certificate-validated TCP confirmed zero title columns on primary and 24 nullable `NVARCHAR(160)` title columns on isolated. The legacy catalog query returned 12 rows on both schemas, and a title-aware query returned 12 rows on isolated. The review confirmed that direct and nested Prisma queries explicitly select the title-bearing models' fields and omit both title keys when disabled. Authenticated order-editor rendering and live title-enabled application acceptance with the restricted isolated identity remain pending.

The owner accepted the scoped refactor on December 6, 2026. Preserve its existing regression and browser evidence. A subsequent certificate-validated metadata check found both application logins enabled and mapped to isolated users with matching SIDs. Both logins default to primary, and both isolated users have explicit database `DENY CONNECT` despite the corresponding role grants. This explains the isolated runtime connection rejection and blocks restricted application acceptance under the current access policy.

## Application title acceptance

The role Create and Edit forms use the existing GWP-018/019 path. They display separate Persian and English inputs, normalize changed values for review, preserve omitted values and submit an explicit null to clear a title. The Edit form retains the original label and exact title comparison snapshot. After a successful save it advances that snapshot without discarding the form or grid state. The classification selector localizes its display without changing account type IDs or authorization codes. The authorization grid qualifies its status filter and sort against the underlying entry, so the localized account type join cannot make those fields ambiguous.

Catalog and order selection use the existing product, category, variant and unit title projections. Price lists remain keyed by stable codes in existing price lookups. Role and account type titles appear in the existing authorized role and profile surfaces. Permissions and trusted actions have localized read projections. Protected permission types retain their current classification checks and maintenance boundary. Menu and menu-type management remain under NAV-001. Catalog, unit and price-list maintenance forms remain with UC-008 and UC-009. No management workflow was added just to expose a title field.

Twenty-seven focused tests passed for form rendering, normalized and cleared guarded arguments, exact edit snapshots, localized projections, search, stable paging, and authorization. A certificate-validated read-only isolated SQL check fetched two active roles in stable ID order with their stored titles and localized classification, found all four role rows populated, and returned three matching products for a Persian Yeh title pattern. Existing access and population evidence remains recorded. Signed-in browser acceptance and a live post-change create and edit check through the restricted application credential remain pending because that credential was unavailable to the executing process.

### Manual acceptance checklist

Use the approved isolated single-login application session. The executing process lacks that credential and no isolated listener was available. All items are mandatory. Owner confirmation is pending.

| #   | Acceptance ID | Owner action and observable expected result                                                                                                                                               | Status  |
| --- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1   | ML-UAT-01     | As authorized staff, create and reopen a test role. Both titles persist, Persian spelling is preserved, English is lowercase, and surrounding whitespace is trimmed.                      | BLOCKED |
| 2   | ML-UAT-02     | Edit both titles, then clear each independently and reload. The other title stays intact. Clearing both restores display of the original label.                                           | BLOCKED |
| 3   | ML-UAT-03     | Switch between Persian, English and Arabic. Verify title fallback, search by either title, filter by role status, and page sorted results without duplicate or missing rows.              | BLOCKED |
| 4   | ML-UAT-04     | Use an account without role administration rights. The protected settings route and mutations deny access and no role changes.                                                            | BLOCKED |
| 5   | ML-UAT-05     | As an authorized seller, open the order editor and select a customer and catalog item. The editor loads usable options and the public catalog displays and searches the populated titles. | BLOCKED |
