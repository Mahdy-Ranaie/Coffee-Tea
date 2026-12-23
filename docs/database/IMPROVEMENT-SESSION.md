# Deferred Improvement Session

The owner approved this scope decision on 2026-12-03. All future implementation, enhancement, optimization and dedicated maintenance of in-memory database or business persistence adapters is deferred to the Improvement Session. Reopening any deferred work requires explicit owner approval and does not change the authoritative persistence architecture.

| Existing IDs                                                                                      | Work assigned to the deferred session                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `repository-unit-of-work`                                                                         | In-memory repository and Unit of Work implementation, snapshot publication, performance tuning and dedicated maintenance.                                                                                  |
| `session-authentication`, `staff-authentication`, `dynamic-authorization`, `account-provisioning` | Enhancements and dedicated maintenance of the in-memory credential, session, verification, RBAC and provisioning stores. Preserve the completed work and original evidence, including `RBAC-29` in UC-007. |
| `demo-catalog`                                                                                    | Implementation, enhancement and maintenance of the in-memory demo repository as a database substitute.                                                                                                     |

These are existing technical IDs. No individually numbered open in-memory database tasks were found in the reviewed inventory. Historical implementation, refactor and QA records retain their IDs and outcomes. Use the same disposition for any existing task identified later and retain its original ID, owning entry and evidence. [Technical inventory](../../PROJECT-INDEX.json) · [UC-007 task record](../use-cases/UC-007-dynamic-rbac.md)

The active database scope prioritizes SQL Server relational repositories, Prisma integration and approved guarded procedures. Retain temporary adapters until their corresponding SQL Server replacements are verified. After relational cutover, persistence failures surface through the existing application error handling, with silent fallback to in-memory or JSON business state prohibited. Test fixtures, test doubles and ordinary temporary computation remain available. Existing security, integrity and acceptance requirements apply throughout. [Database closure plan](DATABASE-CLOSURE-001.md)

## Production database account hardening

Defer explicit `VIEW ANY DATABASE` denial enforcement and production-specific database account hardening under the existing DB-R05 and ACCESS-02 through ACCESS-08 traceability. Complete the hardening and verify the explicit denial before any production deployment. The isolated development warning applies only to a missing explicit discovery denial. Least privilege, actual cross-database isolation, certificate-validated application TCP and mandatory integrity checks remain DB-R05 acceptance gates. [Isolated verification gates](ssms/access/isolated/README.md#execution-order-after-approval)

## Comprehensive isolated permission diagnostics

Defer comprehensive administrative verification under DB-R05 and ACCESS-08, including redesign of the consolidated diagnostic. The owner reported SQL Server error 15590 because the diagnostic used cookie-based impersonation inside dynamic batches. That diagnostic could not establish effective permissions. Pre-cutover differences against the phase 06 matrix were expected. Use actual restricted application connections and focused integration tests for isolated development acceptance. Keep approved grants, protected writes, actual business database isolation, migration integrity and certificate-validated application connections mandatory. Production requirements still apply. [Application-driven verification](DATABASE-CLOSURE-001.md#application-driven-isolated-verification)

## Database connection-level privilege separation

The earlier owner deferral of connection-level privilege separation is historical. On December 21, 2026 the owner authorized Delivery 1 to restore existing restricted runtime and guarded executor identities to match verified effective grants. Use the established ProductFlow_App runtime identity and ProductFlow_GuardedWriter guarded executor identity, each via its existing restricted server-only connection and reused Prisma pool. The migration and authorized administration account sa is handled through the separate existing owner credential workflow and is rejected by both application connection factories. Credential creation, permission changes and any further infrastructure changes remain separately gated. [ADR-26](ADR-26-GUARDED-WRITES.md#execution-and-transaction-boundary)

## Database delivery tooling

Defer investigation of the local development filesystem performance warning. Existing PERF-001 acceptance evidence remains valid. Revisit filesystem performance in the Improvement Session if it affects development or delivery.

DB-SIMPLIFY-002 retains the earlier DB-SIMPLIFY-001 deferral of ML-ACCESS-01 wrapper development, temporary identity lifecycle automation, repeated administrative diagnostics and optional verification infrastructure. Preserve earlier tooling and evidence for reference. Active development uses ProductFlow_Dev directly. Additional development databases are no longer required; applicable backup-file, transaction, rollback, security, audit and data-integrity checks stay in scope.

## Deferred order interface work

The following requirements remain deferred under the existing order workflow. Reopening requires owner approval. [Order use cases](../USE-CASE-INDEX.json)

- `ORD-UI-01` — Display product and variant separately.
- `ORD-UI-02` — Display SKU separately.
- `ORD-UI-03` — Display an explicitly labelled unit price.
- `ORD-UI-04` — Update displayed unit price when the selected unit changes using existing pricing rules.
- `ORD-UI-05` — Display the calculated line subtotal.
- `ORD-UI-06` — Support localized product, variant and unit titles.
- `ORD-UI-07` — Preserve existing pricing, discount and authorization rules.
