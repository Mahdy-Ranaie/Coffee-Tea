# DB-R06 credential bootstrap and refresh eligibility

The owner separately approved F01 and F02 execution on 2026-12-03. Both executed in order on `ProductFlow_Dev_ADR26_Isolated` at `c23018\MYSQL` after both correction hashes and all 13 existing hashes matched. F01 inserted 13 verified synthetic credentials and 13 matching audit events. F02 was applied on one certificate-validated owner session using the reviewed SQLCMD batches and isolated session context. The stored module and its individual execution grant were verified. The eligibility-loss probe verified the bound revocation, unaffected sibling, missing successor, audit and receipt, then rolled back. The temporary owner setting was removed. The owner has approved history registration for `20261203000100_db_r06_refresh_eligibility`. The owner completed history reconciliation on December 5, 2026. See the execution evidence below.

## F01 controlled credential bootstrap

The [owner-only bootstrap](../../scripts/bootstrap-isolated-credentials.cjs) reads the existing ignored `data/local/synthetic-password-hashes.json` and matches the complete hash inventory to the original synthetic account IDs and mobiles. It accepts only the current Argon2id PHC profile. It never reads a plaintext credential inventory. Live accounts must still match the original ID and mobile, have a verified mobile, and satisfy the existing guarded eligibility function. Pending and inactive seed accounts receive no credentials.

After approval, supply `PRODUCT_FLOW_DB_BOOTSTRAP_OWNER_URL` only in the owner process. Use the percent-encoded `sqlserver://LOGIN:PASSWORD@CERTIFICATE_HOST:TCP_PORT/ProductFlow_Dev_ADR26_Isolated` form and the reviewed `PRODUCT_FLOW_DB_CA_FILE`. Keep this secret out of the application process, command arguments, configuration files and logs. With the two original migration rows still reconciled, run:

```powershell
node scripts/bootstrap-isolated-credentials.cjs --apply-isolated
```

The operation takes the exclusive authorization lock in a serializable transaction and inserts missing rows with version zero and one redacted audit event per insertion. Existing rows are preserved. The report includes candidate, eligible and inserted counts. A rerun after success inserts zero rows and produces no additional audit. Verify a designated eligible synthetic account can sign in using the guarded flow after composition is ready. Test an existing credential, an inactive account and a pending account. If an execution fails before reporting success, check counts and audit before retrying.

## F02 additive refresh correction

The [migration](migrations/20261203000100_db_r06_refresh_eligibility/migration.sql) changes only `guarded.RotateRefresh`. A known, unconsumed token bound to an active, unexpired session whose owner no longer meets account eligibility revokes only that session. The procedure records the revocation and the existing denied refresh outcome and receipt in the caller's serializable transaction. It creates no successor. Replay, eligible success, expiry, unknown tokens and receipt reconciliation retain their deployed behavior. An `UNAUTHENTICATED` security outcome still commits before returning the public denial.

After F01 and separate approval for F02, use an approved owner session in SSMS SQLCMD Mode on the isolated database. The approved execution target for this package is the isolated database. Future primary deployment needs separate approval.

```sql
:ON ERROR EXIT
USE [ProductFlow_Dev_ADR26_Isolated];
GO
EXEC sys.sp_set_session_context
    @key = N'ADR26_approved_target',
    @value = N'ProductFlow_Dev_ADR26_Isolated',
    @read_only = 1;
GO
:r "D:\Develop\Coffee&Tea\Develop\Coffee-Tea\docs\database\migrations\20261203000100_db_r06_refresh_eligibility\migration.sql"
GO
```

Use controlled synthetic sessions in isolated test transactions to verify the changed module, its individual grant, current token with lost eligibility, unaffected sibling session, no successor, receipt replay, existing replay behavior, successful eligible rotation and rollback leaving no session or audit change. Preserve the two applied migration files and their history rows.

## Approved F02 history reconciliation

Use the approved execution configuration with Prisma 7.8.0 and `PRODUCT_FLOW_DB_EXEC_URL` supplied only to the certificate-validated owner process. Confirm the direct owner session, exact instance and database, encrypted TCP, and exactly two completed, non-rolled-back history rows with their approved hashes. Match the stored `guarded.RotateRefresh` definition to the F02 procedure batch and the migration file to SHA-256 `284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a`. With those prerequisites met and no F02 row present, record the already-applied migration.

```powershell
npx prisma migrate resolve --applied 20261203000100_db_r06_refresh_eligibility --config docs/database/prisma.execution.config.mjs
```

Verify exactly three completed, non-rolled-back rows against the approved checksums and confirm `prisma migrate status` reports the isolated database up to date using the same execution configuration. On December 5, `MSSQL$MYSQL` resumed and both restricted application connections passed live acceptance. The certificate-validated Prisma adapter verified the direct isolated owner session, exact stored F02 definition and the two completed history rows with approved hashes. The Prisma 7.8.0 CLI failed with P1011 during TLS negotiation. That attempt stopped before registration, and the temporary owner setting was removed.

A read-only Prisma 7.8.0 CLI probe using the isolated runtime identity reproduced P1011 inside the Windows sandbox. Schannel reported `0x8009030E` (no credentials available in the security package). The same probe outside the sandbox reached SQL Server and returned the expected history permission denial. The CLI used the certificate hostname and its `trustServerCertificateCA` JDBC option with encryption enabled. The application adapter uses `PRODUCT_FLOW_DB_CA_FILE` to supply its CA to the Node driver. The successful restricted probe establishes CLI connectivity only. The owner then completed the approved reconciliation locally outside the sandbox. [Prisma SQL Server connection options](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/sql-server#connection-details)

## Owner execution evidence

On December 5, 2026, the owner reported successful local PowerShell reconciliation on `ProductFlow_Dev_ADR26_Isolated` at `c23018\MYSQL`. The script verified the stored F02 definition and used history-only Prisma reconciliation. The owner verified three completed, non-rolled-back rows with the following checksums and confirmed that Prisma 7.8.0 reported the database up to date.

| Migration                                   | SHA-256                                                            |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `20261201000100_db001_initial`              | `bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab` |
| `20261202000100_adr26_guarded_writes`       | `87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7` |
| `20261203000100_db_r06_refresh_eligibility` | `284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a` |
