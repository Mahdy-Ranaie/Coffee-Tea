# DB-SQL-001 SSMS execution runbook

The owner approved physical design, script generation and the development target. The scripts have offline checks only. After separate execution approval, use the new dedicated `ProductFlow_Dev` database on `c23018\MYSQL` (SQL Server 2022 Enterprise). [ADR-25](../ADR-25-DEVELOPMENT-SQL-SERVER-EDITIONS.md) permits SQL Server 2022 Developer and Enterprise in the approved development environment. Keep `Temp01` and `Test01` outside the execution scope.

Use the [DB-EXEC-001 owner checklist](DB-EXEC-001-OWNER-CHECKLIST.md) for frozen checksums, target preflight, supplemental verification and approval checkpoints.

## SQL-01–12 execution order

| Step | File or checkpoint                                                                                                           | Scope                                                                                                                                             |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Review prerequisites and recovery below                                                                                      | SQL-01 and SQL-11                                                                                                                                 |
| 2    | [01-create-development-database.sql](01-create-development-database.sql)                                                     | SQL-02. Creates ProductFlow_Dev with the approved collation and refuses an existing database.                                                     |
| 3    | Select ProductFlow_Dev explicitly in SSMS and open [migration.sql](../migrations/20261201000100_db001_initial/migration.sql) | SQL-03–09. Creates tables, then restrictive FKs, specified checks and indexes, and inserts reference and clean synthetic data in one transaction. |
| 4    | [03-verify-clean-baseline.sql](03-verify-clean-baseline.sql)                                                                 | SQL-10. Read-only verification of the untouched seeded baseline. Run before opening application access.                                           |
| 5    | Reconcile Prisma history using the strategy below                                                                            | SQL-09                                                                                                                                            |
| 6    | Retain execution evidence and obtain approval before application cutover                                                     | SQL-11 and SQL-12                                                                                                                                 |

Use the approved development instance and a deployment identity with only the required administrative access. Confirm the instance, database name, collation, operator, change window and backup location in the execution record. Keep application identities disconnected throughout bootstrap. Run the entire migration batch. The script refuses an unexpected target, an existing transaction, concurrent bootstrap, and user objects. Every application FK is restrictive.

## Fixture and identity reconciliation

The generator checks the raw fixture checksums and consumes 232 records across 20 files, including eight empty files. Physical seed rows include normalized variant-unit links, user-role and role-permission assignments, generated pending-account invitations, stable type and action references and a bootstrap audit marker. This expansion does not alter source fixtures. The 68 list prices and one fixed C-1001 price preserve list fallback and the customer association. Native hierarchy paths are allocated parent first. Explicit identity inserts into empty tables advance identities to the largest supplied value, so a separate reseed command is unnecessary. Verify identity continuity on the authorized instance before cutover.

Sessions, credentials, OTPs, verification grants and archived runtime snapshots are excluded. The initial authorization seed contains the approved source-backed roles, permissions and trusted actions. Endpoint and menu materialization requires the reviewed route-key and endpoint bindings and remains tracked under NAV-001/RBAC-002. Seeded type definitions do not grant any authority. Hierarchy moves, last-Super-Admin protection, authorization, price precedence, proof consumption and other cross-row invariants remain the responsibility of approved transaction-scoped adapters.

The 413 physical rows reconcile to 232 source rows and 181 generated rows.

| Generated rows                            | Count |
| ----------------------------------------- | ----: |
| Menu and permission types                 |    10 |
| Permissions and trusted actions           |    88 |
| User-role and role-permission assignments |    44 |
| Pending invitations and bootstrap audit   |     3 |
| Variant-unit relations                    |    34 |
| Price lists                               |     2 |
| Total generated rows                      |   181 |

## One migration source and Prisma history

The checked-in `migration.sql` is the authoritative initial migration for both SSMS and Prisma history. Run `node scripts/generate-db001-sql.cjs --check` offline to verify its bytes against inputs. After authorized SSMS execution and successful verification, record its exact SHA-256 and register the same migration name as applied using Prisma's supported migration resolution workflow against that exact database and migration directory. Confirm the schema and migration history agree before any deployment. Do not synthesize rows in the Prisma history table or rerun this bootstrap through an automated deploy command. Never regenerate a migration after it has been applied. Future changes use a new reviewed migration.

For the execution approval package, pin the Prisma configuration to `docs/database/schema.prisma` and `docs/database/migrations` and have it read the approved connection URL from the secure environment. After verified SSMS execution, the history operation is Prisma 7.8.0 `migrate resolve --applied 20261201000100_db001_initial` using that configuration. Confirm the recorded migration and checksum before enabling any future deploy workflow. Preserve the checked-in LF bytes.

DB-FIX-001 resolves the reported Prisma 7.8.0 P3019 mismatch. Keep `provider = "mssql"` in `migration_lock.toml` for the pinned migration engine and `provider = "sqlserver"` in `schema.prisma` for the Prisma datasource. The execution manifest tracks the corrected lock file checksum. The migration SQL retains its frozen checksum. [Pinned SQL Server engine connector](https://github.com/prisma/prisma-engines/blob/3c6e192761c0362d496ed980de936e2f3cebcd3a/schema-engine/connectors/sql-schema-connector/src/flavour/mssql.rs#L186-L188)

The owner-reported live status check passed the provider check, connected over TLS, authenticated and found the single unapplied migration. The owner later confirmed successful reconciliation, final backup verification and administrator password rotation. [Execution evidence](DB-EXEC-001-OWNER-CHECKLIST.md#exec-08-execution-evidence-and-prisma-history)

The DB-ACCESS-001 runtime login and role package is separate from bootstrap and migration history. Its SQL is prepared offline and requires separate owner authorization for provisioning and enablement. [Runtime access policy and scripts](../DB-ACCESS-001-RUNTIME-ACCESS.md)

The ADR-26 package has its own additive migration, checksum manifest and isolated restore checks. The initial execution manifest remains the frozen baseline. [ADR-26 execution package](guarded/README.md)

## Backup, rollback and recovery

Before any authorized work, retain an external backup of any applicable existing development baseline and rehearse a restore under a separate database name. An existing ProductFlow_Dev requires separate review and fails creation. Take a verified checkpoint of the newly created target before schema creation, and another after verification and history reconciliation. Preserve backup file hashes, the fixture manifest, script checksums and execution results.

On failure, stop. The schema and seed batch rolls back on a handled error; database creation is a separate operation. Reconnect using a fresh session before inspecting a failed run, since connection-specific settings may remain. Compare the actual schema, fixture state and migration history to the recorded checkpoint. If rollback did not restore the expected state, restore the verified checkpoint using a separately approved recovery procedure. Never drop, truncate, overwrite or baseline a partially applied database to recover. Rehearse failure and restoration on the approved isolated instance before application cutover.
