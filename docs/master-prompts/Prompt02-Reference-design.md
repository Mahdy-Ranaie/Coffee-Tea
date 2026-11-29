# Prompt02 — Reference design

Product Flow | Specification v0.0.1 | 2026-11-28 | Proposed baseline for owner review

## 1. Visual identity

Original premium coffee identity: brown, cream, warm neutrals. Suggested starting tokens: #38271E, #765335, #B89164, #F5F0E8, #52734D; validate contrast before use. No legacy barbecue imagery, branding or restaurant page copy. Use shadcn/ui and Tailwind CSS, semantic HTML, responsive layouts, accessible interactions, consistent typography and spacing. Persian default, English and Arabic translations; Persian and Arabic RTL, English LTR. Set document lang and dir on change; use logical CSS properties; Vazirmatn for Persian, compatible fallbacks. Light, dark and system themes. Display dates in Jalali calendar; use configurable shop timezone. Provide visible keyboard focus, reduced motion, accessible names, keyboard navigation, and WCAG 2.2 AA as a design target.

## 2. Shared UI components

Offer Modern Blue, Classic Coffee and Classic Tea as content colors. Classic Coffee retains the warm reference palette. Classic Tea uses #39734D in light mode and #86C99A in dark mode. Persist the content color independently of Light, Dark and System display mode. Default to Modern Blue and System. Use centralized semantic variables for all nine combinations. System applies the entire selected family at the device brightness. Explicit Light and Dark use white and black canvases respectively, with components styled by the selected family. Keep success, warning, error and informational colors stable across content palettes. Check text and control contrast, keyboard focus and responsive RTL and LTR layouts.

Use consistent app shell, header, sidebar, shortcut navigation, KPI cards, charts, data table, filters, pagination, column settings, form controls, dialogs, loading/empty/error states and notifications for local UI feedback (no customer notification system). Mobile-first layouts and mobile-optimized order entry. Complex forms use pages; simple operations use accessible modal dialogs. Support standard invoice entry and POS-style selector. Reuse one ConfirmDialog for add, edit and delete submissions everywhere, and for consequential transitions. Show operation, target and impact; confirm/cancel, focus management, keyboard support, pending state, duplicate-submit prevention and error recovery. Confirm before mutation, not before every keystroke or opening a form; cancellation preserves input. No full page reload after mutations. Forms use Zod-compatible required/type/format/range/length checks aligned with DB constraints, localized errors, accessible labels and server validation.

## 3. Media and delivery

Preserve original image independently; never serve it unnecessarily to tables or catalog. Generate responsive compressed derivatives (WebP/AVIF where supported) via background jobs. Suggested widths: 160 thumbnail, 320 small, 640 medium, 1280 large; retain aspect ratio, never upscale by default. Store originals/variants and product-image associations with metadata, dimensions, storage keys, content type and processing status; validate uploads, size and file content. Local dev storage and S3-compatible production; authorize private downloads. Use Next.js Image responsive sizes, explicit dimensions/aspect ratios, placeholders, lazy loading, priority only for critical above-fold images. Use owner-provided product images only. Prohibit artificial or AI-generated product images and automatic external downloads. Request and track missing files in docs/MEDIA-FILES.md with product identity, filename, resolution, format, destination and usage. Keep workflows usable with a shared placeholder. Preserve originals and require owner approval before deleting existing media. Automatic local derivative processing is permitted.

## 4. Performance and quality

Route-based splitting; lazy-load charts, POS editor and PDF previews where measured useful. Server Components by default, Client Components for interactivity; Suspense for independent sections. Use server-side pagination, bounded results and virtualized selectors when justified. Localize state, stable keys, selective memoization based on profiling, avoid broad context/state updates, target query invalidation; avoid unnecessary parent/child re-renders and full-page refresh. Do not load dashboard bundles on landing. Separate public caches from authenticated data. Test mobile/tablet/desktop, RTL/LTR, light/dark, text wrapping, contrast, focus, images, loading, error recovery and performance. Measure before setting performance budgets; prioritize working initial UI and iterative refactoring.

## 5. Foundation components

Use a single typed ServerDataGrid with configurable columns and filters, server search and sorting in both directions, filtered counts, page sizes of 10, 25, 50 or 100 by default, loading, empty and error states, and manual refresh. Reset to the first page on search or filter changes. Use semantic table headings and a contained horizontal scroll region where columns need more space on small screens. Use logical styles, accessible controls and translated labels in both directions.

The foundation includes local Vazirmatn, light/dark/system preferences and Intl Persian-calendar formatting. The shared Modal and ConfirmDialog use shadcn-style Radix primitives. Confirmation starts with focus on Cancel, restores focus after closing and keeps the draft available when a save fails.

Presentation consumes browser-safe DTOs and shared schemas. Submit confirmed writes through trusted application entry points and let those entry points resolve application services through server composition. Keep repository access, transaction state and token keys behind the server boundary.

Show a small localized indicator in the staff layout while the temporary development identity is active.

Use the Prompt05 fake data marker for temporary dashboard statistics, report calculations and UI code that reads or manages sample business records. Record these sources in `docs/FAKE-DATA-TRACKING.md` so their replacements can be verified against SQL Server before cleanup.

The customer-first order editor uses server-paginated selectors, owner-provided responsive images or the shared missing-image placeholder and central pricing previews. Show debt and stock as warnings during editing. Confirm every save and consequential action. Display expected status stages separately from actual Jalali-dated transition history.

UC-004 shares server-paged queries across Gallery, Grid, List, Data Grid, Quick Sell / POS and Showcase. Persist layout, image size, aspect ratio, fit, density, column count, visible fields and sort independently of the theme. Switching layouts preserves query and draft state.
