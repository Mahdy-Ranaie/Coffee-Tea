# DB-001 migration and recovery plan

All stages are design drafts. Approve physical schema and execution separately.

DB-PRICE-001 [draft 0016](../migrations/drafts/0016_price_scope_draft.sql) imports 68 list prices and one fixed customer price. Resolve the list code or preserved customer ID independently, require exactly one scope, and reject duplicate prices within a scope. Keep fixed customer pricing ahead of list fallback.

After trusted actions are mapped, apply ADR-24 [draft 0015](../migrations/drafts/0015_menu_and_permission_types_draft.sql). Seed the protected references, backfill from the reviewed classification map, reject unmapped entries, and then enforce required type FKs.

1. Establish isolated `ProductFlow_Dev`, pin SQL Server and Prisma with the mssql adapter, and verify offline schema validation. Use encrypted connections, separately provisioned migration and application identities, secret configuration outside Git, and an isolated test database. Set and test the collation and transaction policy.
2. Resolve draft 0008 dependencies by creating classifications, base users/roles and catalog/customer references before order relationships. Preserve original IDs.
3. Apply the 0009 credential, session, refresh, OTP, rate and audit design. Apply 0010 role and permission history and trusted registry. Reconcile 0011 customer ownership, single account lifecycle, invitations and bound proofs before adding final uniqueness.
4. Apply 0007 order, revision, line, acceptance, status, invoice, FIFO and allocation dependencies. Add additive menus, role menus and trusted endpoint metadata from the DB-001 descriptive draft.
5. Import immutable synthetic fixture files using a versioned checksum manifest. Detect normalized collisions, orphan references, scope incompatibilities, oversized values and duplicate keys before committing. Preserve IDs and relationships. Advance identity counters above imported maxima. Seed role/action relationships from current source rules.
6. Import mutable business data only from the selected committed order generation and a matching inventory/account/customer export. Process-memory authorization and customer changes require an explicit capture and mapping. Resolve unlinked customers before import; never merge based on display name. Exclude Playwright state, credentials in plaintext, authenticated sessions, refresh tokens, OTP messages and outstanding proofs. Load approved synthetic Argon2id hashes privately for configured fixtures, preserving pending accounts without hashes.
7. Reconcile counts, referential integrity, C-1001 ownership, order and invoice totals, role grants and allocation balances. Require a second import to verify the identical manifest or fail on drift. Initialize fresh sessions after cutover.
8. Rehearse restoring a pre-migration backup in the isolated environment and compare checksums and key totals. On failure roll back the transaction when possible; otherwise stop writes, restore the checkpoint, and resolve the manifest before retry. Retain the current JSON/memory providers until QA-002 acceptance.

The [clean fixture manifest](FIXTURE-IMPORT-MANIFEST.json) records 232 records across 20 files. The 13 existing numbered business generations were copied to ignored `.cache/db-001-runtime-archive` and checksum-verified against the originals. Neither copy is part of the initial import.

Apply ADR-23 [draft 0014](../migrations/drafts/0014_integer_relational_keys_draft.sql) to the physical catalog, action and history design before import. Use the reviewed [code-to-ID map](FIXTURE-RELATIONAL-MAPPINGS.json) for the frozen fixture baseline. Keep existing integer IDs. Resolve legacy unit IDs as unit codes and project codes back into existing DTOs from related rows. Resolve invitation and order-revision tuples before writing dependent proof, line, acceptance, invoice or audit rows. Reject unknown or duplicate mappings and append new mappings without renumbering existing IDs.

Apply the [DB-HIER-001 category design](DB-HIER-001-DESIGN.md) during the catalog stage, before product references are loaded. Preflight codes, parents and cycles, assign stable IDs from a reviewed code-to-ID map, and allocate paths parent first. Verify both the parent FK and native path before enforcing final constraints. Preserve product category codes and leave the source fixture manifest unchanged.
