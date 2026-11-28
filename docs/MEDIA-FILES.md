# Media files

Use owner-provided or properly licensed assets. No legacy barbecue assets. Store original uploads separately from optimized derivatives (suggested widths 160/320/640/1280). Local development storage; S3-compatible private production storage. Keep metadata and storage keys in SQL Server; validate content and size, generate derivatives by background jobs, authorize private media/invoice downloads. Use responsive Next.js Image, placeholders and lazy loading. Do not commit private media, customer invoices or secrets. No production assets supplied yet.

Milestone 01 configures responsive Next.js image widths that include 160, 320, 640 and 1280 px and enables WebP output. Uploads, storage, derivative jobs and media metadata remain planned. Keep originals separate and use display variants with explicit dimensions, responsive sizes and placeholders when integrating catalog media.

The local order selector uses generated 96 × 96 WebP placeholders under `public/mock/orders/`. Next.js Image presents them in compact product rows. Replace them with approved product media during catalog integration.
