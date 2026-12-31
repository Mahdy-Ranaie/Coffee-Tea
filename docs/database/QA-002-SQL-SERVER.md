# QA-002 proposed SQL Server verification

DB-SQL-001 provides an offline-checked bootstrap and reconciliation scripts. For QA2-01–10, record the migration checksum, prove the target guards refuse an existing database or unexpected schema, verify the clean seed and identity continuity, then reconcile Prisma history against the same migration. The owner reported successful bootstrap, physical verification, recovery rehearsal, migration reconciliation and final backup verification. Runtime access and adapter scenario results remain pending.

Use the [DB-EXEC-001 checklist](ssms/DB-EXEC-001-OWNER-CHECKLIST.md) for these same IDs. Record actual catalog and fixture checks, manual expression comparison, checksum and restore evidence after separate execution approval.

These are 60 proposed scenarios. For each, record starting state, operation, expected outcome, durable rows and audit evidence where applicable. Existing QA and FIXAUTH runs establish contract baselines. SQL Server evidence is pending separate authorization. Preserve 100% applicable security evidence and technical traceability. Coverage is optional.

**DB-SIMPLIFY-002 (December 18, 2026).** Retain all QA2 identifiers and prior results. For development, run applicable authorized live QA on ProductFlow_Dev, including direct preflight and reconciliation, integrity and authorization checks, and QA2-09 checksummed backup-file verification. The earlier restoration rehearsal and isolated scenario infrastructure are historical evidence. No additional development database is required. Empty-schema and isolated-schema tests may use offline evidence or fixtures; record any unavailable or production-specific verification separately. Destructive restoration requires separate approval. [Active policy](../master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy)

## Database and migration

Reuse QA-001–008, QA-096.

- QA2-01 — empty schema.
- QA2-02 — migration repeat safety.
- QA2-03 — drift detection.
- QA2-04 — PK preservation.
- QA2-05 — FK rejection.
- QA2-06 — unique indexes.
- QA2-07 — CHECK constraints.
- QA2-08 — Unicode collation.
- QA2-09 — backup restore.
- QA2-10 — restrictive deletes.

## Accounts and authentication

Reuse QA-009–028, QA-049–064, FIXAUTH-01–11.

- QA2-11 — 17 fixture accounts.
- QA2-12 — password eligibility.
- QA2-13 — global mobile collision.
- QA2-14 — OTP concurrency.
- QA2-15 — pending activation.
- QA2-16 — invitation renewal.
- QA2-17 — refresh rotation race.
- QA2-18 — replay revocation.
- QA2-19 — password reset.
- QA2-20 — deactivation versus refresh.

## Roles permissions and menus

Reuse QA-029–048, FIXAUTH-12–16.

- QA2-21 — multi-role union.
- QA2-22 — area isolation.
- QA2-23 — inactive role suppression.
- QA2-24 — revoked menu link.
- QA2-25 — revoked action link.
- QA2-26 — parent pruning.
- QA2-27 — cycle rejection.
- QA2-28 — delegated grant ceiling.
- QA2-29 — last Super Admin race.
- QA2-30 — metadata cannot grant access.

## Forms and administration

Reuse QA-065–076, QA-093–095.

- QA2-31 — name search.
- QA2-32 — exact code search.
- QA2-33 — exact ID search.
- QA2-34 — stable pagination.
- QA2-35 — role-name collision.
- QA2-36 — assignment confirmation.
- QA2-37 — stale selection rejection.
- QA2-38 — safe audit display.
- QA2-39 — localized navigation.
- QA2-40 — self-profile field isolation.

  PROFILE-002 adds offline evidence for omitting undeployed personal fields and allowing only the signed-in subject's approved fields after activation. Live field persistence and owner acceptance are pending. [UC-025 verification](../use-cases/UC-025-own-profile.md#offline-implementation-and-deployment-gate)

## Business data and relationships

Keep all 60 IDs for DB-REVIEW-FIX-001. Add probes to QA2-04–09 for frozen type seeds, collation exceptions and collisions, and clean-fixture restore. Extend the account/authentication and authorization scenarios with expiry boundaries, duplicate current rows, replay, binding mismatches, cleanup and assignment history. Extend QA2-41–60 with deliberately mismatched order/revision, variant/unit, seller/batch and menu-parent pairs, and verify atomic rejection and audit behavior.

DB-PRICE-001 extends QA2-04–07 and QA2-47. Verify import of the 68 list prices and the fixed C-1001 price, reject both or neither scope, reject duplicates in each scope and prove fixed-price precedence and list fallback for other customers.

ADR-24 adds TYPE-01–10 probes to the existing database, RBAC and administration scenarios. Verify protected type seeds and required FKs, classify all source-backed permissions, reject invalid type/route combinations, hide empty groups and denied actions, and verify that menu assignment or a type change cannot grant direct execution or bypass delegation.

ADR-23 extends QA2-04–07 and QA2-51–60. Verify that every physical FK is INT and targets an INT IDENTITY primary key, then check fixture code mapping, restrictive deletes, duplicate business keys, invoice/order revision agreement, invitation recipient/purpose agreement and unchanged code-based DTOs.

Reuse QA-077–092, FIXAUTH-13–14.

- QA2-41 — C-1001 eligible order.
- QA2-42 — accepted current-revision pending visible; draft and unaccepted pending hidden.
- QA2-43 — cancelled from private draft hidden.
- QA2-44 — cancelled after accepted submission or confirmation remains visible.
- QA2-45 — cross-customer denial.
- QA2-46 — revision acceptance binding.
- QA2-47 — price rounding.
- QA2-48 — FIFO ordering.
- QA2-49 — stock rollback.
- QA2-50 — immutable final invoice.

## Integration and persistence

Reuse QA-097–100, FIXAUTH-17–20.

- QA2-51 — registration atomicity.
- QA2-52 — activation rollback.
- QA2-53 — fulfillment race.
- QA2-54 — retry idempotency.
- QA2-55 — restart durability.
- QA2-56 — fresh session after import.
- QA2-57 — isolated test schema.
- QA2-58 — adapter parity.
- QA2-59 — production fixture isolation.
- QA2-60 — technical and security traceability.

Inventory-specific probes belong within these scenarios: category parent cycles, variant/unit price keys, exact base-unit conversions, active assignment filtered keys, expired proof cleanup without losing needed replay evidence, and separate case-folded role-name and stable-code semantics.

Keep the 60 scenario IDs. Add [DB-HIER-001 probes](DB-HIER-001-DESIGN.md) to QA2-04–09 for backfill, constraints and recovery; QA2-41–50 for category scope and preservation of product associations; and QA2-51–60 for atomic subtree movement, competing writers, driver projections and repository parity.

[DB-ACCESS-001](DB-ACCESS-001-RUNTIME-ACCESS.md) extends the existing scenarios with runtime identity probes. QA2-02–03 and QA2-09 cover reconciled migration history isolation, frozen checksums and the owner-reported final backup verification. QA2-11–30 cover encrypted runtime authentication, allowed account and token lifecycle changes, read-only registries, append-only audit and protected assignment columns. QA2-41–50 cover read-only catalog access, permitted FIFO updates and denial of changes to order snapshots. QA2-57–60 cover exact role grants, unrelated database denial, lack of schema or administrative privileges, and parity with transaction-scoped adapters. Run these probes only after separate runtime approval. The offline checks do not establish live runtime permissions.

ACCESS-F01–F08 add probes within the same IDs. QA2-11–20 cover password policy, disabled expiration, secret rotation and one-way token transitions. QA2-21–30 and QA2-38 cover protected account and grant writes, registry maintenance isolation and atomic audit. QA2-48–50 cover append-only inventory movements and immutable snapshots. QA2-57–60 cover inherited view-column access, migration history, dormant maintenance users, preserved guest behavior, and unverified results for unavailable or restricted databases. Exercise audited retention and transaction parity after separate runtime approval.

ADR-26 preserves GUARD-01–08 within the same scenario IDs. QA2-02–03 and QA2-57–60 inspect the 42-table additive target, exact object-level grants, separate guarded identity, maintained isolation and credential rotation. QA2-11–30 and QA2-38 verify persisted actor and proof binding, delegated authority, last Super Admin protection, and atomic security audit. QA2-51–54 and QA2-58 verify transaction-scoped adapter behavior, commit-versus-rollback outcomes, deterministic keyed digests, expired-request denial and redacted reconciliation after an uncertain commit. [GUARD acceptance matrix](../migrations/drafts/DB-ACCESS-002-ADDITIVE-DESIGN.md#guard-01-through-guard-08-acceptance)

DB-ACCESS-003-FIX adds probes within the existing QA2 IDs for recovery binding and FK constraints, legacy recovery restart, refresh-only logout and its race with rotation, and authoritative GUARD mapping. DB-R03 records offline package checks. Live outcomes remain pending under DB-R04 through DB-R07. [Amendment acceptance matrix](ADR-26-DB-ACCESS-003-FIX.md#acceptance-additions-within-existing-qa-002-scenarios) · [Package verification](ssms/guarded/README.md)

For QA2-02–03 and QA2-57–60, confirm the owner may use local Shared Memory or certificate-validated TCP on the approved instance. Verify the original-login and target checks independently of transport. Confirm remote owners and both application identities use certificate-validated TCP, and record client-side certificate validation separately from SQL's encryption result. These live probes remain pending. [ADR-26 connection policy](ssms/guarded/README.md#connection-policy)

Under ADR-22, for HIER-05–07, race a nested creation against movement of its parent and a second creation under the destination. Check that committed rows have unique paths and matching parent IDs, and that rejected or timed-out mutations leave the whole tree unchanged. Exercise self, descendant and missing-parent rejection. For HIER-08–10, verify strict and inclusive navigation, breadcrumb order, subtree counts and preservation of the five fixture categories, two roots at baseline and five product links.

## QA2-40 acceptance evidence

The owner confirmed all four PROFILE-001 manual checks passed on December 7, 2026. [Owner acceptance](../use-cases/UC-025-own-profile.md#manual-acceptance-checklist)
