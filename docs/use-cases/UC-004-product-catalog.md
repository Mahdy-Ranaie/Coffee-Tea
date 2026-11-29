# UC-004 Multi-View Product Catalog

## Approved requirements

- Offer Gallery, Grid, List, Data Grid, Quick Sell / POS, and Showcase layouts over a shared catalog query. Persist layout, image size, aspect ratio, fit, density, grid columns, visible fields and sort preferences independently of the application theme.
- Keep search, filters, sorting, page, customer context and draft selections when switching layouts. Search product names, variants, SKUs and barcodes on the server. Apply direct or descendant category filtering, variant and availability filters, authorized price ranges, stable sorting and bounded pagination.
- Use existing seller pricing and allocated inventory rules. Keep variants, units and quantities in the existing order editor, and leave inventory unchanged when selecting products or saving draft orders.
- Give authorized sellers a clean customer presentation with descriptions, images, prices, variants and coarse availability. The server must omit internal stock, purchase costs, profits, suppliers and private notes. Preserve the seller's identity.
- Keep original images separately and serve optimized responsive image variants. Hidden images produce no requests. Use the existing semantic theme and localized RTL and LTR controls.

## Local implementation

`/catalog` displays published fixture products from the configured public selling price list. The staff editor reuses its selected customer, seller allocation and existing draft pipeline. Customer presentation opens in a separate tab with the same seller session and that customer's applicable prices. Each audience has its own browser preference cookie. Quick Sell adds directly to the existing draft and offers inline unit and quantity controls in the editor.

Product queries use `IProductCatalogService` and `IProductCatalogRepository`, with the existing JSON order catalog supplying price and stock data. Both public and presentation endpoints use an allowlisted response projection. Price sorting and range filters use the first priced selling unit for each variant. Public availability is derived from eligible stock in the synthetic allocations. Customer presentation uses the selected seller's eligible stock as a boolean.

The catalog uses a reusable placeholder icon until the owner supplies the listed product images. Next.js can render lazy optimized variants at 160, 320, 640 and 1280 pixels once owner-provided media is registered. The image policy and replacement list are in [Media files](../MEDIA-FILES.md). Catalog layout and media changes reuse the same query cache. Requests use the shared grid pagination and do not poll.

The public and presentation versions of Quick Sell are read-only. Catalog UI labels are available in Persian, Arabic and English. The supplied synthetic product and category names and descriptions are English business data.

## Consolidated documentation

At the next pre-commit review, reconcile this use case with Prompt01 sections 4–5, Prompt02 sections 2–5, Prompt03 sections 2 and 4, Prompt05 sections 3–4 and 6–8, the project index, media guidance and changelog. Review approved SQL Server design separately before introducing catalog persistence or running migrations.
