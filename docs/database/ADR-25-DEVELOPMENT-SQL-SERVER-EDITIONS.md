# ADR-25 SQL Server development editions

Approved on 2026-12-02 against local baseline `00ff8975008cb4bf70def78383e9ba8273cf9a25`. This approval covers the target decision and offline artifact updates. Database execution remains frozen pending separate approval.

| Requirement | Approved scope                                                                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EDITION-01  | The confirmed target is SQL Server 2022 Enterprise on `c23018\MYSQL` with a new dedicated `ProductFlow_Dev` database.                                                                                                                         |
| EDITION-02  | Accept SQL Server 2022 Developer and Enterprise in the approved development environment. The Enterprise allowlist includes the core-based edition. Limit the guard to major version 16 and reject unsupported or unavailable server metadata. |
| EDITION-03  | Apply the same edition and instance checks to SSMS preflight, database creation, the initial migration and both verification scripts. Retain the existing database guards and keep `Temp01` and `Test01` outside the execution scope.         |
| EDITION-04  | Regenerate the SQL and refresh the DB-EXEC-001 SHA-256 manifest. The migration's target guard is the only change to its SQL. Preserve all physical definitions, including 41 tables and 72 foreign keys, and all 413 seed rows.               |
| EDITION-05  | Record the target in the affected master prompts and database documents. Preserve ADR-01 through ADR-24, SYNC-001 and all 60 QA-002 scenarios.                                                                                                |
| EDITION-06  | Verify the artifacts offline against the local Git baseline. Database connection, SQL execution, Prisma history registration and GitHub delivery require separate approval.                                                                   |

The edition guard uses documented `SERVERPROPERTY('EditionID')` values for Developer (`-2117995310`), Enterprise (`1804890536`) and Enterprise Core (`1872460670`). Enterprise Evaluation has its own ID and is outside this allowlist. [Microsoft SERVERPROPERTY reference](https://learn.microsoft.com/en-us/sql/t-sql/functions/serverproperty-transact-sql#edition)

Follow the [DB-EXEC-001 checklist](ssms/DB-EXEC-001-OWNER-CHECKLIST.md) for runtime evidence after execution approval.
