# Media files

## Permanent product image policy

Use only product images supplied by the owner. The owner can provide their own photos or manually obtain images they have permission to use. Never generate artificial or AI product images or automatically download external images.

When an image is missing, record the product name, product ID or SKU, required filename, recommended resolution and format, destination directory, and intended use below. Ask the owner to obtain and provide the file. Use the shared placeholder icon meanwhile. Product browsing, selection, pricing and orders must work with missing images.

Preserve owner originals separately from public derivatives. Automatic resizing, compression, thumbnail generation, and WebP or AVIF conversion are permitted for supplied originals. Next.js uses responsive widths of 160, 320, 640 and 1280 pixels. Uploads, background derivative jobs and database media metadata remain planned.

## Missing images to supply

Please download or select one real product photo for each row and place it in `data/mock/catalog-media/owner-originals/`. The names below use the stable product IDs. After receipt, process each original into its corresponding `public/media/products/<product-id>.webp` source and register that source on the product record.

| Product              | Product ID | Required filename | Recommended resolution | Recommended format | Destination directory                      | Intended usage                                            |
| -------------------- | ---------: | ----------------- | ---------------------- | ------------------ | ------------------------------------------ | --------------------------------------------------------- |
| House Coffee         |         10 | `10.jpg`          | 1920 × 1280 px         | JPEG               | `data/mock/catalog-media/owner-originals/` | Public catalog, seller selector and customer presentation |
| Single-Origin Coffee |         11 | `11.jpg`          | 1920 × 1280 px         | JPEG               | `data/mock/catalog-media/owner-originals/` | Public catalog, seller selector and customer presentation |
| Loose Leaf Tea       |         20 | `20.jpg`          | 1920 × 1280 px         | JPEG               | `data/mock/catalog-media/owner-originals/` | Public catalog, seller selector and customer presentation |
| Herbal Tea           |         21 | `21.jpg`          | 1920 × 1280 px         | JPEG               | `data/mock/catalog-media/owner-originals/` | Public catalog, seller selector and customer presentation |
| Reusable Tin         |         30 | `30.jpg`          | 1920 × 1280 px         | JPEG               | `data/mock/catalog-media/owner-originals/` | Public catalog, seller selector and customer presentation |

## Existing synthetic files

All nine files below need replacement wherever product photos are used. They are retained on disk pending owner approval for removal. Product records use the shared placeholder in the meantime.

| Files                                                                | Size           | Origin                                                   | Affected products                                  |
| -------------------------------------------------------------------- | -------------- | -------------------------------------------------------- | -------------------------------------------------- |
| `public/mock/orders/coffee.webp`, `tea.webp`, `tin.webp`             | 96 × 96 px     | Generated placeholders from the original order selector  | Coffee IDs 10 and 11, tea IDs 20 and 21, tin ID 30 |
| `public/mock/catalog/coffee.webp`, `tea.webp`, `tin.webp`            | 1280 × 853 px  | Optimized derivatives of the AI-generated catalog images | Same products                                      |
| `data/mock/catalog-media/originals/coffee.png`, `tea.png`, `tin.png` | 1536 × 1024 px | AI-generated catalog originals                           | Same products                                      |

## Consolidated documentation

This policy is recorded in AGENTS.md. At the next consolidated pre-commit review, carry it into the media requirements in Prompt02 and reconcile the references in Prompt01 section 4, Prompt05, UC-004 and the fake data inventory.
