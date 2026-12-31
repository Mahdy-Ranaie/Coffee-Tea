# UC-021 — Final invoice PDF

The owner approved server-side rendering and private storage for v0.1.0-pre.1. The dedicated delivery group is `feature/invoice-pdf` targeting `develop`. The current staff workflow generates the PDF on the first authorized download after completion.

## Contract

- `GET /api/v1/staff/orders/[id]/invoice?format=pdf` validates the order UUID and format. The existing JSON download remains the default. Both require an active staff actor with `order.invoice`. A seller can access their own orders. The existing management scope permits cross-seller access.
- The service requires a completed order and a final snapshot. It checks access before every storage read, including repeat downloads. The existing SQL read validates the invoice number, kind, order reference and total. No migration or additional grant is required.
- The renderer uses the saved invoice number, order number, timestamp, Customer name and code, product and Variant names, SKU, selling Unit, quantities, prices, discounts and totals. Jalali dates use the shop time zone. The renderer reads no current prices or inventory and excludes staff notes, costs and account information.
- Playwright drives sandboxed Chromium with offline rendering, disabled page scripts and embedded Vazirmatn glyphs. A4 pages repeat the line headers and include page numbers. Persian and Arabic use RTL layout. English uses LTR.
- The staff page shows progress and allows retry after failure. The server returns a private, uncached attachment. The browser receives no storage path or public URL. UC-026 must verify Customer ownership independently before using the authorized snapshot renderer.

## Private storage

The server derives a SHA-256 key from the immutable snapshot, locale, shop time zone and layout version. Concurrent requests share one in-flight render per key within a process. A successful write publishes one file per key even across processes. Different locales have distinct PDFs. Rendering or storage errors clear the pending request for retry.

Development uses `data/runtime/invoice-pdf/` outside the web root. The server writes a temporary file and links the finished file atomically. Restrict directory access to the application account. Production requires a private S3-compatible bucket, HTTPS, conditional PUT and the SDK credential provider. Set `PRODUCT_FLOW_INVOICE_S3_BUCKET`, `PRODUCT_FLOW_INVOICE_S3_REGION` and `PRODUCT_FLOW_INVOICE_S3_ENDPOINT` on the server. Use a private `invoices/` prefix with scoped read and create permissions. The production server needs sandboxed Chromium and the two bundled font subsets.

## Verification

- UC-021-AC-01 — PASS offline. Verified final-only access, staff permissions, seller scope, JSON compatibility, invalid formats, rejection of caller-supplied paths and authorization before cached reads.
- UC-021-AC-02 — PASS offline. Inspected one English page and three Persian pages. Checked shaped RTL text, repeated headers, page numbers, embedded glyphs, all 28 Persian line identifiers and snapshot amounts. Corrected the customer separator and reviewed all four pages again.
- UC-021-AC-03 — PASS offline. Eight concurrent requests shared one render. Local publication handled competing writes. Incomplete output and render failures allowed retry. Mocked S3 requests verified conditional creation and collision recovery.
- UC-021-AC-04 — BLOCKED. Verify live staff downloads and retry with the restricted runtime. Verify the approved private bucket and actual deployment browser separately after provisioning approval.

Owner UAT remains deferred. Preliminary documents and review links are outside this release.
