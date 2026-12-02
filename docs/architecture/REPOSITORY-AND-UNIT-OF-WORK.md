# Repositories and Unit of Work

`IAccountTypeRepository` exposes the complete reference set for enum consistency checks, including inactive rows the application must reject at classification time. The SQL Server replacement will use unique codes and foreign keys from users and roles. Keep this protected reference outside generic write repositories. See the [account type draft](../migrations/drafts/0008_account_types_reference_draft.sql).

The application defines `IReadRepository`, `IUpdateRepository`, `IWriteRepository`, and `IRepository`. Read contracts accept an ID and a module-specific query constrained by `GridRequest` and return `GridPage` from list operations. Create and update input types are separate from entity types. Business workflows decide which write operations to expose and enforce invariants at that boundary.

`InMemoryReadRepository` reuses the list pipeline with a typed search, filter and comparison policy. It returns null for missing IDs. The specialized demo repository adds lookup by code and an explicitly scoped transaction repository for updating the editable sample. Future FIFO, allocations and ownership-aware reads belong in specialized ports.

## Transaction behavior

`IUnitOfWork.execute` runs a callback with a group of repositories. The in-memory implementation uses structured-cloneable snapshots. It clones the current snapshot, binds the repositories to one mutable draft, and publishes a detached copy after the callback succeeds. On callback failure it discards the draft and propagates the original error. Publication is delegated to the snapshot store as one operation. A store must provide an atomic publication operation for its persistence medium.

A Unit of Work instance rejects overlapping calls, including nested calls. Distinct browser requests have distinct unit instances. The demo stores one synthetic label in the current browser’s cookie. Concurrent changes from separate requests are governed by the last cookie response applied by that browser. The in-memory tests cover staged changes, successful publication, rollback, and error propagation within one instance.

## Local order JSON transactions

The seller order workflow uses `JsonUnitOfWork`. It starts from the latest numbered generation and stages separate mutable files in a new directory. Only a complete generation becomes visible. Concurrent writers compete for the same next generation, and a failed publisher retries its read and workflow against the latest committed data. Readers hold one immutable generation for their operation. Runtime directories are ignored and prior generations are retained for local inspection.

## Local authorization transactions

The development authorization Unit of Work serializes writes across requests in one process. It binds grant and audit repositories to one detached draft, checks the actor against that draft, and publishes only after successful work. Order writes hold the same authorization serialization boundary while their order transaction completes. The authorization repository retains committed snapshots for reads and all audit records until restart. [Dynamic authorization](AUTHORIZATION.md)

Provisioning extends that publication boundary to the account directory, new customer records, first credentials, invitation and verification state, sessions and current assignments. Authentication uses a typed view of the same store. Read-only session resolution can revalidate the actor while a protected writer holds the serialization boundary. [Account provisioning](ACCOUNT-PROVISIONING.md)

## SQL Server and Prisma

After database approval, implement interactive Prisma transactions in infrastructure. Supply every participating repository with the same transaction client and keep repository methods confined to that context. Select isolation and concurrency control for each workflow’s invariants. FIFO completion, movement, invoice, loyalty and audit writes belong in one transaction. Schedule PDF generation, SMS and external storage after commit or through a transactional outbox when needed.

The local JSON order store discards staged changes after failure, rejects an unexpected regular file at a generation destination and retries competing publications from the winning snapshot. The local tests cover these filesystem behaviors. SQL Server isolation, locking, durability and concurrency across processes require integration tests against the approved database. Keep draft migrations descriptive, unique and documented under `docs/migrations/drafts/` while the database execution freeze applies.

The DB-ACCESS-001 development runtime role grants explicit object access and limits updates to workflow columns. Future adapters must respect append-only history and the separate deployment identity. Verify allowed operations and denial probes before runtime enablement. [Runtime access policy](../database/DB-ACCESS-001-RUNTIME-ACCESS.md)
