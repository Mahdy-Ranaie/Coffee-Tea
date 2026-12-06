# UC-004 Multi-View Product Catalog

## Approved requirements

- Offer Gallery, Grid, List, Data Grid, Quick Sell / POS, and Showcase layouts over a shared catalog query. Persist layout, image size, aspect ratio, fit, density, grid columns, visible fields and sort preferences independently of the application theme.
- Keep search, filters, sorting, page, customer context and draft selections when switching layouts. Search product names, variants, SKUs and barcodes on the server. Apply direct or descendant category filtering, variant and availability filters, authorized price ranges, stable sorting and bounded pagination.
- Use existing seller pricing and allocated inventory rules. Keep variants, units and quantities in the existing order editor, and leave inventory unchanged when selecting products or saving draft orders.
- Give authorized sellers a clean customer presentation with descriptions, images, prices, variants and coarse availability. The server must omit internal stock, purchase costs, profits, suppliers and private notes. Preserve the seller's identity.
- Keep original images separately and serve optimized responsive image variants. Hidden images produce no requests. Use the existing semantic theme and localized RTL and LTR controls.

## Local implementation

`/catalog` displays published products from the configured public selling price list. In isolated SQL Server mode, the catalog and staff editor use the same relational product, pricing and allocation sources. Customer presentation opens in a separate tab with the same seller session and that customer's applicable prices. Each audience has its own browser preference cookie. Quick Sell adds directly to the existing draft and offers inline unit and quantity controls in the editor. [DB-R06 status](../database/DATABASE-CLOSURE-001.md)

Product queries use `IProductCatalogService` and `IProductCatalogRepository`. In SQL Server mode the repository applies search, category scope, variant, price and availability filters, stable sorting, count and pagination in SQL. It hydrates only the selected variant IDs under the same read transaction. Price sorting and range filters use the first priced selling unit, with fixed customer prices taking precedence over the assigned price list for each unit. Public availability uses eligible allocations across sellers. Customer presentation uses the selected seller's eligible stock as a boolean. Both public and presentation endpoints use an allowlisted response projection. [Primary verification](../database/DATA-SYNC-001.md)

The catalog uses a reusable placeholder icon until the owner supplies the listed product images. Next.js can render lazy optimized variants at 160, 320, 640 and 1280 pixels once owner-provided media is registered. The image policy and replacement list are in [Media files](../MEDIA-FILES.md). Catalog layout and media changes reuse the same query cache. Requests use the shared grid pagination and do not poll.

The public and presentation versions of Quick Sell are read-only. Catalog UI labels are available in Persian, Arabic and English. The supplied synthetic product and category names and descriptions are English business data.

The staff order editor uses the shared row action menu to select a customer and add a variant in the catalog Data Grid layout. Quick Sell retains its inline controls. [UI-GRID-001 and owner checklist](../architecture/UI-GRID-001.md)

## Consolidated documentation

The [business use-case inventory](../USE-CASE-INDEX.json) records this workflow as UC-004 and links to its technical implementations. The [project status report](../PROJECT-STATUS.md) records progress and evidence. Review the approved SQL Server design before introducing catalog persistence or running migrations.
