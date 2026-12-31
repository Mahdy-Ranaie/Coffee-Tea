# UC-003 — Published Product detail

Implemented offline under REL-SCOPE-APPROVAL-001, REL-FUNCTIONAL-001 and OPT-004. The public route is `/catalog/[id]`. The dedicated delivery group is `feature/published-product-detail` targeting `develop`.

## Public contract

The [public catalog](UC-004-product-catalog.md) already resolves the configured public price list through `createProductCatalogService`. The catalog reader has both `productId` and the Variant ID. The public projection retains the Variant ID as `id` and exposes `productId` for links. Seller presentation retains its existing field allowlist.

1. Link public catalog entries to `/catalog/[id]` using the Product ID. Validate a positive SQL integer on the server. Resolve the page through the existing catalog service and repository. Use a Product-scoped query and the existing priced Variant projection. Avoid scanning catalog pages for a match.
2. Require an active, published Product, active Variants and selling Units eligible under the configured public list. Return the same unavailable result for missing, hidden or unpriced Products. Use existing localized titles and description, approved placeholder and coarse public availability. Keep authoritative shop availability gated by [Inventory reconciliation](INVENTORY-API-001.md).
3. Keep the public response limited to display fields and public selling prices. Exclude customer-specific prices, exact stock, costs, internal pricing data and account details. Preserve existing seller and presentation behavior.

The existing SQL catalog path requires no new schema, migration or grants. Both the count and paged ID query bind the Product ID. The detail page uses ten Variants per page and displays only eligible priced selling Units. Confirm the existing restricted read path before live verification. Image management and multilingual description expansion remain deferred.

## Focused acceptance checks

UC-003 offline implementation passed 26/26 focused tests across three suites, TypeScript, scoped ESLint and Prettier. Static rendering and captured SQL verified Product links, bounded published Variant reads, public prices, placeholder and unavailable results. Live SQL and browser verification remain pending.

- UC-003-AC-01. Three sibling Variants with distinct IDs link to the same Product. Staff rows keep plain titles.
- UC-003-AC-02. Invalid, missing, archived and unpublished Products share the unavailable view. Inactive Variants and Variants without a public price are excluded. An empty page for a visible Product links to its first page.
- UC-003-AC-03. Public pricing excludes fixed-customer amounts, exact stock and conversion factors. Existing staff and presentation tests pass.
- UC-003-AC-04. Static rendering verified the shared placeholder and public display. Captured SQL confirms the Product predicate on count and page queries. Live localized browser behavior and actual SQL execution remain pending. Central stock remains unreconciled.

UC-003 follow-up passed 8/8 catalog integration tests, TypeScript, scoped ESLint and Prettier. Verified archived and unpublished exclusions, all three selling Units, public price and field allowlists, coarse availability and static rendering of loading, empty, unavailable and error states. Reused the 18 unaffected SQL projection and catalog tests. The route uses Next.js notFound for unavailable Products. A streamed response can retain HTTP 200 after loading begins. Verify navigation and retry in the live browser after restricted runtime verification.

Next is UC-021. PDF processing and private storage require separate architecture approval.
