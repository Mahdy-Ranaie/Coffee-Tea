# MULTILINGUAL-DATA-001 — Title editing and population preparation

> **DB-SIMPLIFY-002:** Prior isolated and restore-rehearsal execution records and pinned artifacts are historical evidence. Active development migration preflight, execution, reconciliation and verification use ProductFlow_Dev alone with the [current recovery and approval safeguards](../master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy).

> **Historical execution record.** DB-SIMPLIFY-001 retired the isolated development workflow on December 8, 2026. Preserve the approvals, commands, results and pinned files below as evidence. Active development and explicitly authorized functional testing use ProductFlow_Dev. Deployment requires separate approval and a verified target-bound package and recovery checkpoint.

## Existing forms and authorized writes

The existing authorized role Create and Edit forms now have two independently optional title fields behind the disabled role-write setting. The existing confirmation dialog shows each requested title or clear. Server validation trims, lowercases and enforces the 160-character bound. Omitted values preserve existing titles and an explicit blank clears only that title. Existing requests keep their original argument and digest shape.

The [offline GWP-018/019 package](ssms/multilingual-role-writes/README.md) binds normalized titles into the request digest. Edits compare expected title values within the existing role lock and retain the established concurrency and conflict outcomes. The procedures write titles and safe audit deltas in the same transaction. Existing role codes, normalized names, classification, grant checks, protected-role rules and receipts retain their contracts. Live deployment requires separate approval.

Catalog, unit and price-list maintenance forms enter this scope when their authorized write workflows exist. Trusted actions, permission definitions and protected classification tables retain controlled maintenance ownership. Persisted menus and menu types stay under NAV-001.

## Existing-record mapping package

The [proposed mapping](MULTILINGUAL-DATA-001-MAPPING.json) covers all 132 rows in the 12-table isolated inventory. The menus table is empty. Each proposal includes the stable integer ID, the stable code where available, and expected NULL title values. The first population pass may update only NULL target columns. Omission leaves that field untouched. Existing labels, codes and other fields are outside the write set. Replacing a populated title requires explicit separate approval.

All 132 Persian values were reconstructed and verified by strict UTF-8 byte round-trip. Applied the 15 reviewed wording decisions. Read-only product descriptions confirmed a house blend, loose-leaf brewing and a metal tin. The existing SKU identifies Sencha. The inventory does not establish sale by weight or a base-model meaning for Standard, so the proposals use neutral wording for those cases. All row IDs, stable codes and existing labels match the frozen seed verification artifact. The retried live comparison on the isolated database matched all 132 rows exactly by stable ID, available code and original value, with no missing or unmapped rows. The `menus` table remained empty.

Review the proposed title values before compiling any import batch. Require the exact approved target, reviewed mapping checksum, verified backup and rollback, restricted approved executor, and transactional row counts and audit. Verify original business values and relationships before and after. The mapping is a review artifact and authorizes no writes.

## Isolated execution approvals

All execution scopes below target only `ProductFlow_Dev_ADR26_Isolated` on `c23018\MYSQL`. The isolated migration and its read-only comparisons passed. The owner separately approved ML-EXEC-01 history registration, ML-EXEC-02 GWP-018/019 deployment with focused acceptance probes, and ML-EXEC-03 atomic population with the verified direct owner identity and existing audit mechanism. Execute in that order. [Deployment evidence](MULTILINGUAL-001.md#isolated-deployment-verified)

| Scope                                 | Pinned artifact and execution gate                                                                                                                                                                                                                                                            | Acceptance evidence                                                                                                                                                                                                                                  |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fourth migration history registration | `20261206000100_multilingual_titles` with SHA-256 `773d3b203df58cd6971ad2701c666cc9f44eb741c1595c4bab1606e3d409291d`. First verify the deployed column definitions and the three existing completed migration rows.                                                                           | Prisma 7.8.0 marks the existing deployment applied without running its SQL. Four completed, non-rolled-back history rows match the approved checksums and status is current.                                                                         |
| GWP-018/019 deployment                | [Isolated procedure package](ssms/multilingual-role-writes/README.md) with SHA-256 `f1b68123bbb90b16b0617cf90db3a6a22283b71a1f95a6db7f042d6008334ae9`. Require all four verified history rows and capture both current definitions and individual grants before execution.                    | Both definitions change atomically. Legacy calls, normalized writes and clears, stale edits, receipt replay, audit atomicity and unchanged grants pass before enabling role-title writes. Disable the write setting for application rollback.        |
| Translation population                | [132-row mapping](MULTILINGUAL-DATA-001-MAPPING.json) with SHA-256 `ae4d21e99b5d40dd315bc7cc68e0a8a4256040534855aca74d4bfdb8c3204f0b`. Require verified recovery evidence, a clean live match on stable IDs, codes and original values, and an approved executor, transaction and audit plan. | Update only reviewed NULL title fields. Abort on unexpected values or counts. Verify actual row counts, original values, relationships and audit records in the approved workflow. Confirm localized title selection and search with populated rows. |

Before population, use verified title-enabled repository reads to exercise NULL fallback and literal SQL samples to check bilingual matching, Persian match priority and locale-specific ordering. Check stable ID pagination through the isolated application. Verification of rendering and ordering populated values through the application remains pending until approved population.

For history registration, use Prisma 7.8.0 with the certificate-validated owner connection in `PRODUCT_FLOW_DB_EXEC_URL` after verifying the exact target and the three-row pre-registration history. Run `npx prisma migrate resolve --applied 20261206000100_multilingual_titles --config docs/database/prisma.execution.config.mjs`, then verify the four history rows and run `npx prisma migrate status --config docs/database/prisma.execution.config.mjs`. Remove the temporary execution setting after use.

For role procedures, retain the pre-deployment definitions and grant inventory, apply the pinned isolated batch in the direct owner session, then verify both definitions and the unchanged grants with the approved focused probes. Keep the write setting disabled through acceptance.

For population, use the authorized direct owner identity and the pinned mapping. The transaction may update 132 rows and 264 title values across 11 populated tables. The `menus` table contributes zero rows. Require byte-exact matches for original values and available codes, both title fields still NULL, and the reviewed row count for each table. Record the executor, target, mapping digest and per-table counts through the approved audit workflow. Abort the transaction on drift, missing rows, unexpected counts or an audit failure. Keep the rehearsal database and backup available. Any destructive restore remains a separate decision.

On December 6, 2026, the ML-EXEC-01 preflight verified local Prisma 7.8.0, the fourth migration file checksum, all 24 deployed NULL title columns and the three original migration history rows over certificate-validated TCP. `PRODUCT_FLOW_DB_EXEC_URL` was unavailable to the executing process. Registration stopped before any database write. ML-EXEC-02, ML-EXEC-03 and isolated application activation remain pending behind ML-EXEC-01.

## Owner continuation after history registration

ML-EXEC-01 and ML-ACCESS-01 passed. Use the [DB-SIMPLIFY-001 completion sequence](#db-simplify-001-completion) and start this section at the guarded package checksum. The earlier migration-status steps below are retained as execution history.

The owner registered the fourth migration. A certificate-validated live read verified four completed, non-rolled-back rows against all four approved checksums. The owner connection is still unavailable to the agent process, so ML-EXEC-01 needs Prisma status from the owner's PowerShell. Run from the repository root with the approved isolated owner connection already set in that process.

The December 6 resume attempt verified that encrypted TCP still reaches the isolated target. `PRODUCT_FLOW_DB_EXEC_URL` remains unavailable and the Windows session fails the direct-owner identity check. Prisma status remains pending. ML-EXEC-02 and ML-EXEC-03 remain authorized and pending in sequence. Both restricted isolated application users have explicit `DENY CONNECT`, so their application acceptance probes require a separately authorized access decision. The access policy was preserved.

```powershell
node ".\node_modules\prisma\build\index.js" migrate status --config docs/database/prisma.execution.config.mjs
if ($LASTEXITCODE -ne 0) { throw 'Stop at ML-EXEC-01.' }
```

After the up-to-date result, check the exact GWP package before including it in SSMS.

```powershell
$roleBatch = 'docs/database/ssms/multilingual-role-writes/01-extend-role-writes-isolated.sql'
if ((Get-FileHash -LiteralPath $roleBatch -Algorithm SHA256).Hash -ine 'f1b68123bbb90b16b0617cf90db3a6a22283b71a1f95a6db7f042d6008334ae9') {
    throw 'Stop at ML-EXEC-02. Guarded package checksum mismatch.'
}
```

Use the direct local Shared Memory owner session with SQLCMD Mode enabled. Keep application writers quiesced. Save the first result grids, then compare the post-deploy definitions and grant inventory. The histories must already be reconciled.

```sql
:ON ERROR EXIT
USE [ProductFlow_Dev_ADR26_Isolated];
GO
IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY(N'ServerName')),N'')
       COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
    THROW 51504, 'Unexpected ML-EXEC-02 target.', 1;
SELECT name, OBJECT_DEFINITION(object_id) AS definition
FROM sys.procedures
WHERE object_id IN (OBJECT_ID(N'guarded.CreateRole'),OBJECT_ID(N'guarded.EditRoleMetadata'));
SELECT OBJECT_NAME(major_id) AS procedure_name, grantee_principal_id, grantor_principal_id, permission_name, state
FROM sys.database_permissions
WHERE class=1 AND minor_id=0
  AND major_id IN (OBJECT_ID(N'guarded.CreateRole'),OBJECT_ID(N'guarded.EditRoleMetadata'))
ORDER BY procedure_name,grantee_principal_id,grantor_principal_id,permission_name;
EXEC sys.sp_set_session_context @key=N'MLW_approved_target',
    @value=N'ProductFlow_Dev_ADR26_Isolated', @read_only=1;
GO
:r "D:\Develop\Coffee&Tea\Develop\Coffee-Tea\docs\database\ssms\multilingual-role-writes\01-extend-role-writes-isolated.sql"
GO
:r "D:\Develop\Coffee&Tea\Develop\Coffee-Tea\docs\database\ssms\multilingual\02-verify-isolated.sql"
GO
SELECT p.name, COUNT(*) AS parameter_count
FROM sys.procedures p JOIN sys.parameters a ON a.object_id=p.object_id
WHERE p.object_id IN (OBJECT_ID(N'guarded.CreateRole'),OBJECT_ID(N'guarded.EditRoleMetadata'))
GROUP BY p.name;
SELECT OBJECT_NAME(major_id) AS procedure_name, grantee_principal_id, grantor_principal_id, permission_name, state
FROM sys.database_permissions
WHERE class=1 AND minor_id=0
  AND major_id IN (OBJECT_ID(N'guarded.CreateRole'),OBJECT_ID(N'guarded.EditRoleMetadata'))
ORDER BY procedure_name,grantee_principal_id,grantor_principal_id,permission_name;
GO
```

Expected parameter counts are 14 for CreateRole and 21 for EditRoleMetadata. Require unchanged grants and 25 guarded entry-point grants. Before ML-EXEC-03, verify old positional calls, title writes and clears, stale edits, receipt replay, audit atomicity and denial of unauthorized edits using authenticated isolated probes. Keep mapped rows untouched during probing. Leave both title settings disabled in the shared application process.

After ML-EXEC-02 passes, generate the population batch locally. The generator verifies the pinned mapping and manifests, encodes the reviewed values without transcoding loss, and does not connect. Copy its printed SQLCMD include into the same verified Shared Memory owner session.

```powershell
$batchPath = Join-Path ([IO.Path]::GetTempPath()) ("ml-exec-03-" + [guid]::NewGuid().ToString("N") + ".sql")
$batch = node scripts/prepare-isolated-title-population.cjs
if ($LASTEXITCODE -ne 0) { throw 'Stop at ML-EXEC-03.' }
[IO.File]::WriteAllLines($batchPath, [string[]]$batch, [Text.Encoding]::ASCII)
' :r "{0}"' -f $batchPath | ForEach-Object { $_.TrimStart() }
```

Require the committed result of 132 rows, 264 values and one audit ID identifying the owner login. Then enable both multilingual flags exclusively in the isolated application environment and verify form authorization, lowercase persistence, display fallback, Yeh/Kaf search, Persian-first relevance, locale sorting and stable ID pagination. Keep primary rollout separately gated.

## ML-ACCESS-01 isolated access window

The owner approved removal and restoration of the two isolated database `DENY CONNECT` entries. Both entries are granted by `dbo`. The available Windows session failed the direct-owner check. Read-only effective access probes returned `HAS_DBACCESS=1` for primary and `0` for isolated under both identities. The delivered isolated application connection script requires primary access to be denied. The access window is blocked under the current isolation policy. The first batch below stops before changing permissions when that gate fails. ML-EXEC-01 Prisma status can proceed independently from the owner's PowerShell using the previous command.

The read-only baseline contains 313 permission rows and three role memberships. The SHA-256 fingerprints of their ordered SQL Server JSON projections are `8105FCC869E54CB8328BA6AC6F933C3D4B981E735322012F9E0E08B9E45839A9` and `0F8A891609AAF8CEFF9463F3A40A7650D8FE32416C73209D3A9EC183625F8FB8`, respectively. The owner commands capture a fresh row-level snapshot before the access window and compare it after restoration.

### Approved temporary isolated identities

The dual-login procedure below records the earlier access window. For the current owner-approved continuation, use the [single application login continuation](#single-application-login-continuation).

The owner approved dedicated temporary logins ProductFlow_ML001_Runtime and ProductFlow_ML001_GuardedWriter. Each maps only to its existing approved role in the isolated database. The previous window for removing the primary identities' isolated denials is superseded. Their permissions and both denials remain in place. The approved preparation does not change primary access, create roles, or grant individual permissions.

Use the following sequence for the owner-operated window. Keep primary traffic on its existing listener. The wrapper starts a separate isolated listener on port 3002 only after the guarded procedure probe passes. Run from the repository root in a fresh local PowerShell window using the certificate-trusted SQL Server host. TCP 49605 was verified for this running instance. Reconfirm the port after a server restart. Supply the previously approved public certificate or CA path via -CaFile if the CLI or Node adapter needs it. The owner password is prompted securely, and temporary application credentials are generated in memory.

```powershell
.\scripts\open-ml001-isolated-access.ps1 -CertificateHost c23018 -TcpPort 49605
```

### Single application login continuation

ML-EXEC-01 is complete. Reuse the confirmed isolated history and recovery evidence. The owner approved one application credential and pool under ADR-26. With the verified temporary users still mapped and isolated writers stopped, run [the single owner SQLCMD batch](ssms/multilingual/04-consolidate-isolated-application-access.sql) in the verified `sa` Shared Memory SSMS session. It adds the existing executor role to `ProductFlow_ML001_Runtime`, disables only the former temporary writer, and checks effective guarded rights and business database isolation before committing. The approved primary identities, their isolated CONNECT denials, object grants, owner connection, and migration history remain in place.

Use the existing temporary runtime password for the single process-scoped `PRODUCT_FLOW_DB_APP_URL`. Its target and login must be `ProductFlow_Dev_ADR26_Isolated` and `ProductFlow_ML001_Runtime`. Reuse the approved certificate hostname and public CA if required. The deployed primary does not use this flag or connection string. Replace any inherited primary-test database inventory with the owner-verified unrelated database names for the isolated run.

```powershell
$env:NODE_ENV = 'development'
$env:PRODUCT_FLOW_DB_TARGET = 'ProductFlow_Dev_ADR26_Isolated'
$env:PRODUCT_FLOW_ML001_ISOLATED_ACCESS = '1'
$env:PRODUCT_FLOW_DB_UNRELATED_DATABASES = 'ProductFlow_Dev'
node --env-file-if-exists=.env.local node_modules/vitest/vitest.mjs run --config vitest.sql-server.config.mts -t '^verifies the isolated single SQL Server application pool and effective permissions$'
```

Require the shared pool, certificate-validated TCP, 25 guarded procedure grants, all 39 runtime withdrawals, no schema-wide execution or protected direct writes, and business database isolation. Then resume the [pinned ML-EXEC-02 and ML-EXEC-03 sequence](#owner-continuation-after-history-registration) without re-registering or reapplying a migration. Enable title editing only for isolated acceptance after GWP-018/019 deployment. After acceptance or failure, stop the isolated listener and close its sessions, disable the temporary application login, remove the two temporary database mappings according to the existing owner procedure, and compare the original isolated permission and role inventories. Neither temporary login should accept a connection after the window closes.

The 17 focused configuration and profile tests passed. SQL Server 2022 syntax validation passed for the owner batch. All 19 existing package hashes matched. The isolated live test is collected and awaits the owner batch and restricted credential. Primary rollout and the consolidated master prompt Word synchronization are pending their respective delivery gates.

The owner reported successful single-login consolidation. `ProductFlow_ML001_Runtime` is enabled, the former temporary guarded writer is disabled, all 25 guarded procedure grants are effective, and access to six other business databases was denied. This is the owner SSMS result. Actual restricted certificate-validated Prisma TCP and the single-pool permission test are the remaining access gate before ML-EXEC-02 and ML-EXEC-03.

ML-ACCESS-01 access verification is complete. The owner reported one passing focused live single-pool SQL Server test and eight intentionally skipped cases. Reuse its certificate-validated restricted Prisma connection, shared pool, guarded grants, runtime withdrawals and cross-database isolation evidence. Keep the approved temporary access window available through ML-EXEC-02 and ML-EXEC-03 and close it after isolated acceptance or failure.

The owner reported a generic preflight stop at line 297. That line replaced the originating exception. Offline reproduction in Windows PowerShell 5.1 showed that the original `SqlConnectionStringBuilder.DataSource` assignment fails with an unsupported keyword before opening a connection. The wrapper now uses canonical ADO.NET keywords. It reports the failed operation, a safe error code and a fixed explanation without forwarding exception text, credentials, or connection strings. Offline checks verified the endpoint and TLS options, diagnostic redaction, and SQL syntax. Live owner retry remains pending.

The next owner run reached Prisma migration status and reported `GATE`. In Windows PowerShell 5.1, the prior native invocation treated Prisma's normal stderr config notice as a terminating error under `$ErrorActionPreference = 'Stop'`, before the wrapper could capture the exit code. The pinned Prisma 7.8.0 CLI emitted that notice during an offline help test. The wrapper now invokes local Node directly, captures both streams privately and requires exit zero plus the exact up-to-date line. Nonzero exits include the safe Prisma code when available. A zero exit without confirmation reports `EXIT-0/STATUS-UNCONFIRMED`. This failure path precedes temporary identity provisioning. No live catalog query ran during this correction.

ML-EXEC-01 is complete. The owner reported four migrations found and `Database schema is up to date!`. Reuse the four independently verified history checksums. Continue with the direct temporary isolated access step, then ML-EXEC-02 and ML-EXEC-03. The wrapper and retired-login cleanup are outside this continuation.

1. The wrapper checks the owner instance and database, captures the permission baseline, compares all four live and local migration hashes, and runs Prisma 7.8.0 status. If it passes, the wrapper provisions the two temporary identities and verifies actual restricted TLS connections, the 25 guarded grants, the 39 runtime withdrawals, and denial of primary and unrelated business databases.
2. While the wrapper waits, run the [pinned ML-EXEC-02 commands](#owner-continuation-after-history-registration) from the Shared Memory owner SSMS window, starting at the role batch checksum. The wrapper already performed ML-EXEC-01. Confirm the pre/post grants and 14 and 21 procedure parameters. Enter DEPLOYED at the wrapper prompt. The wrapper runs just the focused role probe using the existing approved synthetic staff credential. Its role changes and audit are rolled back. The probe checks legacy calls, title writes and clears, stale edits, receipt replay, and the matching audit entries.
3. When the wrapper reports that the isolated listener is ready, keep its routes quiesced and run the [ML-EXEC-03 population generator and SQLCMD include](#owner-continuation-after-history-registration). Stop on failure. Require 132 rows, 264 values and one audit ID from the finished batch. Before committing, the batch checks every mapped ID, code and original label, verifies all stored title values, and records the owner and mapping digest atomically.
4. Use a fresh browser profile at http://127.0.0.1:3002 only. Sign in as the authorized synthetic seller and render /staff/orders/create. Check category and product selection without saving a business order. At /catalog, switch between Persian, English and Arabic and check expected mapped titles, locale fallback, Persian-first matching, equivalent Arabic and Persian Yeh/Kaf search, locale sorting and stable paging. In an isolated authorized staff session, open /staff/settings/roles and inspect the create/edit title inputs. The rolled-back procedure probe covers actual mutations and the earlier focused validation covers lowercase normalization. Confirm a restricted staff or customer identity cannot use the role administration route. Sign out and record actual results. Keep the primary browser profile separate because cookies are scoped by hostname.
5. Enter VERIFIED only after the SQL and application checks pass. On any failure type STOP. The wrapper stops the isolated listener, disables both temporary logins, removes the two temporary database user mappings, compares the full permission and membership baseline, and clears process credentials.

If the PowerShell process was interrupted before cleanup, stop its isolated application process and close the temporary connections. In the verified direct Shared Memory owner query window with SQLCMD Mode enabled, run the following. Preserve the existing primary and isolated identity mappings and grants. Confirm the output matches the stored original baseline of 313 permissions and three memberships, and retain the evidence with the run.

```sql
:ON ERROR EXIT
USE [ProductFlow_Dev_ADR26_Isolated];
GO
SET XACT_ABORT ON;
IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY(N'ServerName')),N'')
       COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ORIGINAL_LOGIN() <> N'sa' OR SUSER_SNAME() <> ORIGINAL_LOGIN()
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0) <> 1 OR @@TRANCOUNT <> 0
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID
       AND net_transport=N'Shared memory')
    THROW 51534, 'Unexpected isolated cleanup owner session.', 1;
USE [master];
IF SUSER_ID(N'ProductFlow_ML001_Runtime') IS NOT NULL ALTER LOGIN [ProductFlow_ML001_Runtime] DISABLE;
IF SUSER_ID(N'ProductFlow_ML001_GuardedWriter') IS NOT NULL ALTER LOGIN [ProductFlow_ML001_GuardedWriter] DISABLE;
IF EXISTS (SELECT 1 FROM sys.dm_exec_sessions
    WHERE original_login_name IN(N'ProductFlow_ML001_Runtime',N'ProductFlow_ML001_GuardedWriter'))
    THROW 51534, 'Close remaining temporary sessions before removing the isolated mappings.', 1;
USE [ProductFlow_Dev_ADR26_Isolated];
BEGIN TRANSACTION;
IF DATABASE_PRINCIPAL_ID(N'ProductFlow_ML001_Runtime') IS NOT NULL DROP USER [ProductFlow_ML001_Runtime];
IF DATABASE_PRINCIPAL_ID(N'ProductFlow_ML001_GuardedWriter') IS NOT NULL DROP USER [ProductFlow_ML001_GuardedWriter];
COMMIT TRANSACTION;
SELECT name,is_disabled FROM sys.sql_logins
WHERE name IN(N'ProductFlow_ML001_Runtime',N'ProductFlow_ML001_GuardedWriter');
DECLARE @p nvarchar(max)=(SELECT class,major_id,minor_id,grantee_principal_id,grantor_principal_id,type,state
    FROM sys.database_permissions
    ORDER BY class,major_id,minor_id,grantee_principal_id,grantor_principal_id,type,state FOR JSON PATH);
DECLARE @r nvarchar(max)=(SELECT role_principal_id,member_principal_id FROM sys.database_role_members
    ORDER BY role_principal_id,member_principal_id FOR JSON PATH);
SELECT (SELECT COUNT(*) FROM sys.database_permissions) AS permission_rows,
    CONVERT(varchar(64),HASHBYTES('SHA2_256',@p),2) AS permission_digest,
    (SELECT COUNT(*) FROM sys.database_role_members) AS membership_rows,
    CONVERT(varchar(64),HASHBYTES('SHA2_256',@r),2) AS membership_digest;
GO
```

### Recover the two disabled December 6 logins

The owner reported both temporary SQL logins created at 06:24:11.050 on December 6, 2026. A read-only catalog check confirmed both are disabled, default to the isolated database, and have no corresponding users by SID or name across the 11 inspected databases. Their only direct server permissions are their original `CONNECT SQL` grants from `sa`. Neither had an active session, role membership, credential or nonlocal linked-server mapping, owned database, owned server principal or endpoint, or SQL Agent job. GWP-018/019 retained their original 12 and 15 parameters and there was no title population audit.

The previous wrapper disabled the logins and removed their users as designed. It retained the disabled login records, which triggered the next run's existing-name guard. The wrapper now assigns per-run SIDs and can clean up its own provisioning if the result is interrupted or a user mapping was already removed. It skips unrelated or pre-existing identities, retains disabled login records, and verifies the original permissions and memberships. An interrupted process that cannot run cleanup needs owner review.

After explicit approval to remove these two reviewed login records, run the following include in a direct local Shared Memory owner session with SQLCMD Mode enabled. The script rechecks the server, exact login creation time, disabled state, ownership, permissions, sessions and all database mappings. It removes only the reviewed server logins. A retry of the cleanup accepts absent names. The fourth schema migration and its recorded history are outside this cleanup.

The owner approved removal of the two named records. Read-only revalidation matched both disabled logins and found no database user mapping across all 11 databases, unexpected rights, role memberships, ownership, external mappings, Agent jobs, credentials or active sessions. The available Shared Memory session had sysadmin authority and zero open transactions but failed the verified direct owner identity check. Cleanup and the subsequent isolated execution sequence remain pending in the owner's session.

```sql
:r "D:\Develop\Coffee&Tea\Develop\Coffee-Tea\docs\database\ssms\multilingual\03-retire-disabled-ml001-logins.sql"
```

This recovery sequence is historical. Continue the current release using the direct owner sequence below.

## DB-SIMPLIFY-001 completion

The owner closed discretionary database engineering and approved direct completion of the existing isolated release. Reuse the verified restore rehearsal, four migration checksums and up-to-date Prisma result, 132-row source comparison, and single-pool restricted TLS and permission acceptance.

ML-EXEC-03 is complete. After the generator set caller-owned SERIALIZABLE isolation before acquiring the authorization lock, the owner reported 132 populated rows and 264 title values in one transaction. A read-only check independently matched committed audit ID `2010`, outcome `applied`, execution login `sa`, and the approved mapping checksum `ae4d21e99b5d40dd315bc7cc68e0a8a4256040534855aca74d4bfdb8c3204f0b`. The population batch requires the installed 14/21 guarded signatures and validates original values and exact titles before writing the audit and committing.

Continue at step 4. The isolated runtime remains enabled, the former writer remains disabled, and both temporary database user mappings remain present. The isolated application listener was not active and neither the existing application credential nor the direct owner session was available to the agent process. Record the remaining authenticated application checks, final checksummed backup and restored permission baseline through the owner session.

1. In one owner session, keep isolated writers quiesced and follow the [existing guarded package checksum and SSMS include](#owner-continuation-after-history-registration). Stop unless the resulting parameter counts are 14 and 21 and the procedure grants match the recorded baseline. Use the existing direct owner Shared Memory session.
2. In the existing isolated PowerShell with the verified `PRODUCT_FLOW_DB_APP_URL`, run the one focused guarded probe below. It checks the original and extended calls, rollback, stale edits, receipt and audit. Proceed only after a pass.
3. Use the [existing generator and owner SQLCMD include](#owner-continuation-after-history-registration) for ML-EXEC-03. Require the committed 132 rows, 264 title values and one matching owner audit. Preserve the existing recovery checkpoint and verify a checksummed final backup after persistent data changes.
4. With the same single application credential, enable title reads and role-title editing on the isolated listener and verify the authenticated order editor, catalog title search and fallback, stable paging, and authorized role title editing and denial for unauthorized access. Verify the isolated final checksummed backup after the last acceptance writes. Stop the listener, close its connections and use the [existing owner cleanup](#approved-temporary-isolated-identities) to disable the temporary logins, remove their isolated user mappings and compare the 313 permission rows and three memberships to the recorded baseline. Record the actual outcomes.

```powershell
$env:NODE_ENV = 'development'
$env:PRODUCT_FLOW_DB_TARGET = 'ProductFlow_Dev_ADR26_Isolated'
$env:PRODUCT_FLOW_ML001_ISOLATED_ACCESS = '1'
if (-not $env:PRODUCT_FLOW_DB_APP_URL) { throw 'Use the verified isolated application credential.' }
node --env-file-if-exists=.env.local .\node_modules\vitest\vitest.mjs run --config vitest.sql-server.config.mts -t '^verifies ML-EXEC-02 role compatibility and atomic title audit$'
if ($LASTEXITCODE -ne 0) { throw 'Stop before title population.' }
```

### Primary approval scope

Once isolated acceptance is recorded, one explicit owner approval can cover the consolidated deployment to `ProductFlow_Dev` on `c23018\MYSQL`. Scope the approval to the verified predeployment backup, primary-bound fourth migration and history reconciliation, the reviewed GWP-018/019 changes, the approved title-only population after exact primary source checks, and single-login permissions and application cutover. Verify the prepared primary-bound artifacts before any write. The isolated scripts remain bound to the isolated database. Keep writes quiesced through TLS, isolation, guarded authorization, data integrity and focused application acceptance. Verify the final checksummed backup before reopening writes. If a gate fails, retain the checkpoint and stop writes. Destructive restoration remains separately gated. Resume PROFILE-001 acceptance and the recorded application sequence after authorized deployment and acceptance.
