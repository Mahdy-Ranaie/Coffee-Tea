# UNIT-UI-001 and PRICE-UI-001

The owner authorized UI-first implementation under UC-008 and UC-009 on December 15, 2026. Units and Product Prices use the existing development-only Catalog Management dropdown, staff authentication, and D12 eligibility. Each tab owns the synthetic state and discards it on reload. Real APIs, database integration and manual owner acceptance are deferred.

## Units

On `/staff/catalog/units`, find units by code, label or either bilingual title. Filter by maximum quantity decimals and sort by localized label, code or precision. Create a unit, edit its label or titles, and preview removal of an unused unit. The preview rejects precision changes and removal when a variant, price or historical fixture references the unit. It retains the user's draft after rejection.

| Property             | Schema and UI contract                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                 | Positive SQL Server INT. Generated stable identity.                                                                                                                      |
| `code`               | NVARCHAR(24), required, exact binary uniqueness, no leading or trailing whitespace. Code is immutable after creation in preview.                                         |
| `label`              | NVARCHAR(100), required after shared lowercase and trim normalization.                                                                                                   |
| `maxDecimals`        | INT constrained to 0–3. This is quantity precision, independent of price rounding or package conversion.                                                                 |
| `titleFa`, `titleEn` | Independent optional NVARCHAR(160) strings. Preserve Persian spelling, normalize case and whitespace through the existing title contract and clear empty values to NULL. |

The grid exposes both title fields and uses shared locale fallback for the display label. Updated Unit references are visible in the existing fixture variant and pricing selectors. A new unit does not acquire a conversion relationship by being created.

## Product Prices

On `/staff/catalog/prices`, view list prices and fixed customer prices, search by variant, SKU, unit, scope label or amount, and filter by variant or scope type. Select a variant, a unit configured for that variant, exactly one price list or customer, and a whole-rial amount. Confirm creation, amount-only editing, or removal of a fixture price. Price lists and customers are searchable reference lookups. Their management remains separate.

| Property                    | Schema and UI contract                                                                                                                                                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                        | Positive SQL Server INT. Generated stable identity.                                                                                                                                                                                                         |
| `variantId`, `unitId`       | Required existing INT references. The unit is the variant base unit or one of its configured selling units.                                                                                                                                                 |
| `priceListId`, `customerId` | Nullable INT foreign keys. Exactly one is non-null and must exist. Uniqueness is scoped to the variant and unit plus the list or customer ID. Key fields are immutable in the preview editor.                                                               |
| `amount`                    | Nonnegative SQL Server BIGINT from 0 to 9,223,372,036,854,775,807. Accept ASCII digits with surrounding whitespace allowed. Use a canonical decimal string at the browser boundary and compare as BIGINT for exact ordering. Display localized whole rials. |

The preview stores no currency column, promotion, validity interval or quantity-tier field. Customer-price precedence, list fallback, rounding, taxes, and immutable order and invoice snapshots stay in the existing quote workflow. Removing a preview price affects only the fixture. The real write and removal policies require integration approval.

## Contracts and boundaries

The preview reuses strict catalog command and grid schemas, typed `UnitRow` and `ProductPriceRow` DTOs, bounded lookups, stable ID sort ties and tab-local revision checks. The revision is preview metadata. It adds no SQL column. Use ServerDataGrid, shared field feedback, semantic buttons, three-dot menus, ConfirmDialog, EN/FA/AR interface labels and RTL/LTR layout. Each temporary read and write boundary carries the future API TODO and mandatory fake-data tracking. No endpoint, role assignment, new grant, SQL object or business-data fallback is introduced.

- [Schema](../database/schema.prisma)
- [Pricing scope and precedence](../database/DB-001-DESIGN.md#db-price-001-scoped-prices)
- [Validation](../../src/application/validation/catalog-management.ts)
- [DTOs](../../src/application/dto/catalog-management.ts)
- [Fixture adapter](../../src/features/catalog/catalog-management-preview.ts)

## Manual acceptance at integration

1. **UNIT-UI-UAT-01 — NOT RUN.** On Units, create a mixed-case code with bilingual titles. Verify exact code storage, localized display, title clearing, duplicate rejection and the 0–3 precision limit.
2. **UNIT-UI-UAT-02 — NOT RUN.** Search and filter units, edit metadata, and try changing precision or removing a referenced unit. Verify the draft survives rejection and unreferenced removal requires confirmation.
3. **PRICE-UI-UAT-01 — NOT RUN.** On Product Prices, create both scopes for a compatible variant and unit. Verify invalid scope, duplicate price and out-of-range amount feedback, and exact numeric sorting.
4. **PRICE-UI-UAT-02 — NOT RUN.** Edit and remove a test price after confirmation. Verify restricted access, stable pagination, and preservation of the live quote and saved-order behavior during authorized integration.

Record owner confirmation explicitly after the applicable checks. Automated fixture evidence remains separate.

## Unit live integration design checkpoint

December 19, 2026: CATEGORY-DEP-02/03 technical verification is closed. The [UNIT-API-001 design](UNIT-API-001.md) is owner approved and its guarded Unit API and editor are implemented offline. UNIT-DEP-01 executed the exact approved package and technically verified guarded Unit create, metadata editing, unused Unit removal, reference concurrency and recovery. The existing verified Unit read grid and preview acceptance requirements remain the basis for the proposal. Owner UAT stays deferred.

## December 20 Price integration preparation

PRICE-API-001 design preparation after Variant conversion technical closure: read-only ProductFlow_Dev inventory 1/1 PASS, existing 69 prices (68 list/1 fixed), zero invalid scopes, negative amounts, duplicate scopes or missing conversion references; four trusted restrictive FKs, no incoming Price FKs, two filtered unique indexes and trusted scope/amount CHECKs. Current read scopes and fixed-customer precedence preserved. Proposed D01-D06 target create/amount-edit/removal with owner review of live inactive-target eligibility, scoped write authority, removal and historical quote/snapshot behavior. No implementation authorized or executed. See [Price API owner design review](PRICE-API-001.md).

## Live Price implementation preparation (December 20, 2026)

The approved Price create, amount-only edit and removal use the shared confirmation, authorized scoped lookups, current configured selling Units, exact decimal strings and guarded receipt workflow. Live removal warns about future quotations and preserves historical revisions/invoices. The existing explicit tab-local preview is retained. The live path is gated pending exact PRICE-DEP-01 execution and technical verification. See [PRICE-API-001](PRICE-API-001.md). Owner UAT remains deferred.

## Price technical closure and next Supplier design (December 20, 2026)

PRICE-DEP-01 technically closed under audit 274 with 4005/4006 verified backups, 147 postdeployment regression tests, 43 reconciled receipts, exact scope and amount handling and 13 original business digests preserved. See [Price technical closure](../migrations/drafts/PRICE-DEP-01-TECHNICAL-CLOSURE.md). Supplier master design owner review follows in [SUPPLIER-API-001](SUPPLIER-API-001.md); purchasing, inventory postings and lifecycle remain separately gated. Owner UAT deferred.
