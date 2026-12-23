# ADR-26 guarded writes and operation receipts

Approved physical design for DB-ACCESS-002 on `ProductFlow_Dev` at `c23018\MYSQL`. The target inventory is the 41 application tables from DB-SQL-001 plus `dbo.guarded_operation_receipts`, for **42 application tables**. Prisma migration history is infrastructure metadata outside that count. The additive receipt has no foreign keys, so the existing 72 foreign keys and 413 baseline seed rows remain the initial migration's evidence. Deployment and live acceptance require separate approval. [Target inventory](ENTITY-INVENTORY.json) · [Procedure contracts](DB-ACCESS-002-PROCEDURE-CONTRACTS.md) · [Additive deployment and QA](../migrations/drafts/DB-ACCESS-002-ADDITIVE-DESIGN.md)

The approved DB-ACCESS-003-FIX amendment adds recovery-grant linkage and preserves refresh-only logout. The additive target has 42 tables and 73 foreign keys. [Amendment](ADR-26-DB-ACCESS-003-FIX.md)

## Physical operation receipt

The receipt is append-only for the guarded application. GWP-024 records a verified rejection under the original operation ID after rollback. GWP-025 returns a redacted projection only to the guarded service after matching the original authority binding.

| Column               | SQL Server type                       | Constraint                                                                                   |
| -------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------- |
| `id`                 | INT IDENTITY(1,1)                     | Clustered primary key                                                                        |
| `request_id`         | UNIQUEIDENTIFIER                      | Required and globally unique across guarded mutations                                        |
| `procedure_id`       | SMALLINT                              | Required. Original mutation ID 1–8, 11–12 or 14–23                                           |
| `binding_digest`     | BINARY(32)                            | Required keyed digest of the original authority binding                                      |
| `request_digest`     | BINARY(32)                            | Required keyed digest of the canonical operation input                                       |
| `digest_key_version` | SMALLINT                              | Required and positive                                                                        |
| `outcome`            | TINYINT                               | Required. 1 applied, 2 security effects committed, or 3 verified rejection recorded          |
| `reason`             | NVARCHAR(24), Latin1_General_100_BIN2 | Required. Outcome 1 requires `OK`. Outcomes 2 and 3 use the approved stable reason allowlist |
| `resource_id`        | INT                                   | Nullable. Positive when present and allowed only for outcome 1                               |
| `resource_version`   | BIGINT                                | Nullable. Nonnegative when present and requires a resource ID                                |
| `issued_at`          | DATETIME2(7)                          | Required UTC original server issuance time                                                   |
| `completed_at`       | DATETIME2(7)                          | Required database UTC completion time at or after issuance                                   |

Use a unique nonclustered index on `request_id` and a nonclustered retention index on `(completed_at, id)`. The allowed non-success reasons are `INVALID_INPUT`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `EXPIRED`, `REPLAY`, and `RATE_LIMITED`. Procedure contracts restrict each outcome to its eligible reasons. The resource fields are redacted result hints. Receipts contain no request body, raw token, verifier or credential hash and contain no seeded rows.

### Deterministic digests and safe reconciliation

- The trusted verifier computes HMAC-SHA-256 using a separate versioned server secret. Use distinct domains `db-access-002/binding/v1` and `db-access-002/request/v1`, a zero-byte separator and a deterministic canonical UTF-8 payload. Canonical payloads use fixed property names sorted lexicographically, preserve array order and declared string normalization, and distinguish null from absent values. Encode BIGINT and timestamps as canonical decimal and UTC strings and binary values as lowercase hex. Include the procedure ID, request UUID and original issuance in the request binding. A request digest binds the authority digest and every semantically relevant operation input, using the exact same candidate values across retries.
- Bind authority to the verified subject and persisted session, an exact purpose-bound proof occurrence, or the trusted source and attempt scope for eligible anonymous security denials. Use explicit type tags for those three forms. Read the stored key version when matching an existing receipt and compare candidate digests against it. Treat unavailable key material, altered input, procedure or authority, and ambiguous receipt reads as reconciliation failures. Preserve previous key versions for outstanding reconciliation windows and keep keys outside database rows and audit.
- Validate the original server-stamped issuance before any mutation or receipt response. Reject future dates and requests at or past 24 hours, including requests whose receipt was purged or never existed. Recheck the deadline after lock waits. Retry attempts carry the original server envelope. An expired request has no mutation or receipt effect.
- One receipt is permitted per request. A matching receipt returns a redacted outcome without repeating writes, revocation, audit, messages or token issuance. A consumed proof or revoked session may correlate the original request inside the trusted reconciliation path only. A lost token response requires a fresh authentication flow. If commit is uncertain and the authority binding cannot be verified, return an indeterminate outcome for operator reconciliation.
- Retain receipts for **90 days after completion**. The **24-hour reconciliation window** covers retries and lost acknowledgements. Longer receipt retention supports incident review and delayed cleanup. Business audit uses its own retention policy. Physical purge remains outside application grants and waits for separate retention workflow approval.

## Execution and transaction boundary

The owner approved local Shared Memory on `c23018\MYSQL` for ADR-26 database administration and migration execution on 2026-12-03. The DB-ACCESS-001 generated owner scripts follow the same policy. Encryption is optional on that local transport. Owner authorization, original-login checks where required, database targeting and isolation still apply. Application connections and remote administration require encrypted TCP with certificate validation enabled in the client. SQL guards can confirm the session transport and encryption state, and the operator verifies certificate validation in the client. [Execution package](ssms/guarded/README.md#connection-policy) · [Runtime access policy](DB-ACCESS-001-RUNTIME-ACCESS.md#owner-execution-and-validation-gates) · [SQL Server connection metadata](https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-objects/sys-dm-exec-connections-transact-sql)

`guarded` and the referenced `dbo` objects share reviewed ownership. Historical policy: the owner superseded the dual application identity requirement on December 6, 2026. Use one restricted database application login, one password, one server-only connection string, and one shared Prisma pool. The application user belongs to the existing `ProductFlow_Runtime` and `ProductFlow_GuardedExecutor` roles, with database CONNECT and individual object-level EXECUTE on the 25 named procedures. This login has the union of those role permissions. The server verifier, persisted actor or proof checks, fixed procedure dispatch, direct-write restrictions, transactions, locks, receipts and audit remain mandatory. The two maintenance users remain dormant. Connection-level privilege separation is deferred to the Improvement Session. [Transaction and adapter contracts](DB-ACCESS-002-PROCEDURE-CONTRACTS.md#transaction-ownership-locks-and-outcomes) · [Improvement Session](IMPROVEMENT-SESSION.md)

DB-SIMPLIFY-002 establishes ProductFlow_Dev as the sole development database. The December 21, 2026 owner authorization for Delivery 1 restores the established application privilege separation to match verified effective grants. Use the established ProductFlow_App runtime identity and ProductFlow_GuardedWriter guarded executor identity, each via its existing restricted server-only connection and reused Prisma pool. The migration and authorized administration account sa is handled through the separate existing owner credential workflow and is rejected by both application connection factories. Perform migration preflight, execution, reconciliation, integrity and application checks there. Mandatory development creation of backup-verification, rehearsal, isolated and temporary databases is superseded. Validate application access and guarded rights on a schema-compatible revision before live acceptance. Preserve prior isolated, rehearsal and dual-identity results as historical evidence. Retain applicable verified checksummed backup files, transaction rollback, audit and direct-owner safeguards. Primary deployment, permission changes and destructive restoration remain separately gated. [Active policy](../master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy)

## Finding and decision traceability

F01–F05 retain their authoritative definitions from final review. F06–F11 and D01–D08 use the authoritative mapping supplied with GUARD-F14. F12 and F13 reflect the approved amendment. [Amendment](ADR-26-DB-ACCESS-003-FIX.md)

| Finding   | Resolution                                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| GUARD-F01 | Preserve GUARD-01–08 and the existing QA-002 mappings.                                                                |
| GUARD-F02 | Trust server-only verification and recheck persisted actor and proof binding. Actor ID alone confers no authority.    |
| GUARD-F03 | Use one lock order for authorization reads and mutations, account lifecycle, orders, and future approved maintenance. |
| GUARD-F04 | Prevent direct protected writes, dynamic SQL, schema-wide EXECUTE and cross-database ownership chaining.              |
| GUARD-F05 | Define committed success, committed security denial and business rollback explicitly.                                 |
| GUARD-F06 | Canonicalization, deterministic keyed digests and key lifecycle.                                                      |
| GUARD-F07 | Reject future or expired requests using original trusted issuance.                                                    |
| GUARD-F08 | Reconcile receipts safely under their original authority and return only redacted outcomes.                           |
| GUARD-F09 | Withdraw superseded direct grants at cutover.                                                                         |
| GUARD-F10 | Define consistent lock modes, bounded timeouts and concurrency handling.                                              |
| GUARD-F11 | Synchronize the Prisma schema and physical inventory with the approved additive target.                               |
| GUARD-F12 | Persist challenge and versioned browser binding for recovery grants, with legacy retirement at cutover.               |
| GUARD-F13 | Preserve refresh-only logout of the bound session and token family.                                                   |
| GUARD-F14 | Use the authoritative findings and decisions crosswalk.                                                               |

| Decision  | Approved design treatment                                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| GUARD-D01 | Trusted server-only verifier and persisted evidence checks.                                                                                    |
| GUARD-D02 | Adopt the physical operation receipt schema.                                                                                                   |
| GUARD-D03 | Retain receipts for 90 days.                                                                                                                   |
| GUARD-D04 | Limit reconciliation to 24 hours from original issuance.                                                                                       |
| GUARD-D05 | Grant individual EXECUTE on the 25 guarded procedures.                                                                                         |
| GUARD-D06 | 90-day credential rotation owned by the DBA and application operator.                                                                          |
| GUARD-D07 | Use the shared authorization locking protocol.                                                                                                 |
| GUARD-D08 | Require all applicable primary cutover gates before runtime enablement. DB-SIMPLIFY-002 supersedes the former isolated acceptance requirement. |
