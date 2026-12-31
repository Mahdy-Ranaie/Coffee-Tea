# SUPPLIER-UI-001 and INV-UI-001

The owner approved UI-first implementation under UC-011 through UC-014 on December 15, 2026. Both entries use the existing development-only Catalog Management dropdown and server-verified D12 preview access. Eligible preview users inspect and change synthetic stock only inside their tab. Changes reset on reload. Existing seller orders, FIFO completion, customer catalog and primary database are outside the preview.

## SUPPLIER-UI-001

On `/staff/catalog/suppliers`, search suppliers by exact code or normalized name and contact details, sort the grid, filter active or archived suppliers, and confirm create, edit, archive and restore. Archive removes the supplier from new stock selection while existing batch references remain readable. Restoring a supplier restores its eligibility for new preview entries.

| Field           | Preview contract                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| ID and revision | Stable positive INT-style identity and optimistic fixture revision.                                                                               |
| Code            | Required 1–60 characters, no surrounding whitespace, unique exact case, immutable after create.                                                   |
| Name            | Required 1–160 characters after shared business-text normalization.                                                                               |
| Contact name    | Optional 1–100 characters when populated. Preserve personal case and spelling.                                                                    |
| Phone and email | Optional. Work with the existing normalized international phone and case-preserving email local-part validation. Blank input clears these fields. |
| Active          | Required boolean. Confirm archive and restore separately.                                                                                         |

The current schema has no Supplier model or supplier foreign key. These are fixture contracts for integration review. Purchase order entry, receipt against a purchase order, supplier invoicing and supplier balance management keep their separate workflows.

## INV-UI-001

| Route                                  | Preview user story                                                                                                                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/staff/catalog/inventory`             | Inspect batch/location balances, quantities in base units, receipt and expiry dates, and availability. Filter by variant or central versus seller stock. Open confirmed opening-stock, adjustment and transfer forms. |
| `/staff/catalog/inventory/batches`     | Find batches by variant, number or supplier. Review provenance, received and expiry dates and exact cost. Record opening stock without editing an existing batch's stored cost.                                       |
| `/staff/catalog/inventory/allocations` | See seller balances per batch and their eligibility. Allocate from central stock or return to central using the transfer workflow.                                                                                    |
| `/staff/catalog/inventory/movements`   | Browse immutable movement lines with the transaction ID, batch, variant, location, direction, quantity, cost, reason and posting time. Filter by variant and movement type.                                           |

Every opening posts a batch and its positive central movement together. The variant must be active. A supplied supplier must be active, batch number is required and unique per variant in preview, receipt cannot be in the future, and expiry must follow receipt. Expiry is optional. Date-only entries use UTC midnight.

Adjustments address a specific batch and existing location. Increase, decrease, damage and expiry require a reason and a positive quantity. Increases require an eligible batch. Expiry deductions require an expired batch. The journal rejects any operation that creates negative stock.

A transfer connects central stock and one eligible fixture seller in either direction. It consumes eligible stock at the source oldest-first, with batch ID breaking equal receipt times. Each selected batch yields an outgoing and incoming posting with equal quantity and original cost. An expired or not-yet-received batch is ineligible. A shortage, stale revision, or quantity or cost overflow rejects the complete operation before any posting or allocation changes. Seller allocations and inspection balances are derived from the same journal. The actor comes from the authenticated preview shell and each posted operation retains its actor, reason, time and transaction ID. Existing order fulfillment and order-based movement history use their existing services.

### Schema and API boundaries

| Contract          | Mapping and gap                                                                                                                                                                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Batch             | `inventory_batches` already stores `id`, `variant_id`, `received_at`, `expires_at` and BIGINT `cost_per_base_unit`. Supplier and batch number are fixture-only provenance.                                                                                                                                                                |
| Allocation        | `seller_allocations` already stores `id`, `seller_id`, `batch_id`, DECIMAL(19,6) `remaining` and BIGINT `version`. The preview derives these values from seller postings and exposes their base unit and eligibility.                                                                                                                     |
| Movement          | `inventory_movements` requires order, seller, allocation, batch and variant foreign keys plus a positive quantity and cost. Opening, adjustment, central and transfer postings have no valid representation in that table. The preview keeps them in a separate fixture journal with explicit direction and no invented order references. |
| Quantity and cost | Use decimal text and exact scaled integer arithmetic. Preview quantities fit 13 whole and at most three fractional digits and obey the selected base unit's precision. Costs are whole nonnegative IRR within SQL BIGINT; line costs round half up using the existing inventory arithmetic.                                               |

The typed read and command contracts use strict validation, cancellable bounded grids, targeted refresh, stable identifiers and sorting, shared confirmation, localized field feedback and RTL/LTR rendering. Both temporary adapters carry the fake-data marker and future API TODOs. Future integration requires independent server authorization for stock, seller scope and cost fields, a supplier and batch provenance design, a non-order posting and central-stock design, and a single transaction for posting, allocation changes and audit. No physical change or real API is part of this delivery.

[DTOs](../../src/application/dto/inventory-preview.ts) · [Validation](../../src/application/validation/inventory-preview.ts) · [Fixture adapter](../../src/features/catalog/inventory-preview.ts)

## Manual acceptance at integration

The focused automated run passed 12 tests, including supplier validation, stock integrity and the existing catalog preview regressions. The fixture browser verified both navigation entries, a FIFO transfer, seller allocations and all four movement legs from a single transaction. Live integration and manual results remain separate.

1. **SUPPLIER-UI-UAT-01 — NOT RUN.** Create and edit a supplier, verify exact code and contact rules, then archive and restore it. Existing batches retain its reference and new selection excludes archived suppliers.
2. **INV-UI-UAT-01 — NOT RUN.** Post opening stock and check its batch, central quantity, cost and history. Invalid dates, duplicate batch numbers and unsupported precision leave both batch and journal unchanged.
3. **INV-UI-UAT-02 — NOT RUN.** Allocate a quantity spanning two batches and return part to central. Check FIFO selection, paired postings, original cost, balances and seller scope.
4. **INV-UI-UAT-03 — NOT RUN.** Verify reasoned adjustments, expired-stock handling and rejection of negative balances. Confirm an unsuccessful operation does not leave a partial posting.
5. **INV-UI-UAT-04 — NOT RUN.** Verify movement filters, paging, RTL/LTR and a signed-in user's authorization and cost visibility. Confirm projected history has no edit path and existing order FIFO behavior remains intact.

Run manual checks after authorized integration and record explicit owner acceptance separately from the automated fixture evidence.

## Supplier API design preparation (December 20, 2026)

SUPPLIER-API-001 design prepared after Price closure, UC-011. Read-only primary physical inventory 1/1 PASS: 43 business tables, 74 FKs, no supplier/purchase tables or supplier/purchase permissions/actions, 24 batches, 72 allocations, zero movements, no supplier/batch-number columns, three trusted restrictive Batch FK relationships. Existing approved UI contract and global bilingual title rules reused. Proposed D01-D06 cover independent Supplier master, exact immutable code and contact/title fields, archive/restore and future unresolved-purchase rule, separate scoped read/write authority, minimal new table and later batch provenance, guarded atomic transactions/receipts. Owner design/implementation approval pending. No Supplier implementation or schema change. See [SUPPLIER-API-001](SUPPLIER-API-001.md).

## Approved Supplier implementation preparation (December 20, 2026)

SUPPLIER-API-D01-D06 approved. Supplier live scoped reads, metadata fields and titles, confirmed archive/restore, guarded receipt integration and minimal new table draft are prepared. The fixture Supplier and inventory screens remain available in explicit preview. New Supplier table execution and live verification await exact SUPPLIER-DEP-01 approval. Purchase, batch provenance, inventory and FIFO integration remain separate. See [SUPPLIER-API-001](SUPPLIER-API-001.md) and its [deployment package](../migrations/drafts/SUPPLIER-API-DEPLOYMENT.md).

## Supplier technical closure and Inventory design (December 21, 2026)

Supplier master now integrated and technically closed under audit 333 with 43 matched receipts and final recovery backup 4008 PASS. Explicit fixture preview and deferred owner UAT preserved. The next live inventory integration is specified as proposals in [INVENTORY-API-001](INVENTORY-API-001.md).

Owner scope amendment (INV-SCOPE-SIMPLIFY-001, December 22, 2026): the above transfer and clearance fixture designs and verification are historical preview evidence. The v0.1.0-pre.1 preview retains allocation and movement reads. Transfer, clearance and allocation creation remain deferred. INV-BATCH-001 retains verified opening persistence, INV-ADJUST-001 retains single-location corrections, and closure retains existing Order FIFO/stock regression. The current authoritative roadmap is [INVENTORY-API-001](INVENTORY-API-001.md).
