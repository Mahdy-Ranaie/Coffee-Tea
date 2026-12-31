# Prompt02 — Reference design

Product Flow | Specification v0.0.9 | 2026-12-15 | Shared form, action and status design

## 1. Visual identity

Resolve approved status labels through the typed localization keys defined by each EnumClass under STATUS-004. Preserve existing labels and API filter values. Use the shared server query boundary to convert filters to the authoritative identifiers.

Original premium coffee identity: brown, cream, warm neutrals. Suggested starting tokens: #38271E, #765335, #B89164, #F5F0E8, #52734D; validate contrast before use. No legacy barbecue imagery, branding or restaurant page copy. Use shadcn/ui and Tailwind CSS, semantic HTML, responsive layouts, accessible interactions, consistent typography and spacing. Persian default, English and Arabic translations; Persian and Arabic RTL, English LTR. Set document lang and dir on change; use logical CSS properties; Vazirmatn for Persian, compatible fallbacks. Light, dark and system themes. Display dates in Jalali calendar; use configurable shop timezone. Provide visible keyboard focus, reduced motion, accessible names, keyboard navigation, and WCAG 2.2 AA as a design target.

## 2. Shared UI components

Offer Modern Blue, Classic Coffee and Classic Tea as content colors. Classic Coffee retains the warm reference palette. Classic Tea uses #39734D in light mode and #86C99A in dark mode. Persist the content color independently of Light, Dark and System display mode. Default to Modern Blue and System. Use centralized semantic variables for all nine combinations. System applies the entire selected family at the device brightness. Explicit Light and Dark use white and black canvases respectively, with components styled by the selected family. Keep success, warning, error and informational colors stable across content palettes. Check text and control contrast, keyboard focus and responsive RTL and LTR layouts.

Use consistent app shell, header, sidebar, shortcut navigation, KPI cards, charts, data table, filters, pagination, column settings, form controls, dialogs, loading/empty/error states and notifications for local UI feedback (no customer notification system). Mobile-first layouts and mobile-optimized order entry. Complex forms use pages; simple operations use accessible modal dialogs. Support standard invoice entry and POS-style selector. Reuse one ConfirmDialog for add, edit and delete submissions everywhere, and for consequential transitions. Show operation, target and impact; confirm/cancel, focus management, keyboard support, pending state, duplicate-submit prevention and error recovery. Confirm before mutation, not before every keystroke or opening a form; cancellation preserves input. No full page reload after mutations. Forms use Zod-compatible required/type/format/range/length checks aligned with DB constraints, localized errors, accessible labels and server validation.

### STRING-NORM-001 — Mandatory form and search behavior

Accept uppercase, lowercase and mixed-case input. Preserve the user's draft while typing and after rejected submissions. For applicable text, any client-side validation or confirmation preview uses the same normalization and field rules as the server. Show normalized values in confirmation or after save as applicable. Preserve Persian and Arabic spelling, and handle passwords, codes and identifiers under their exact-value contracts. Use actionable, localized correction guidance (BUG-003).

Accept mixed case in search and free-text filters. Send requests through the shared server query contracts and preserve the declared values of exact selectors. The server applies STRING-NORM-001 before validation, regardless of the interface. [Approved policy and field exceptions](../architecture/STRING-NORM-001.md#input-and-persistence-contract)

### BUG-003 — Prominent validation feedback

UI-VAL-D01 applies globally. On failed validation, show a prominent localized red error summary and correction guidance next to affected fields. Use the semantic destructive color with sufficient contrast, explanatory text, accessible field associations, and predictable focus. Keep feedback visible inside the active form or dialog. Preserve non-secret draft values and give users a way to correct and retry. Server validation still governs every write.

### UI-BUTTON-001 — Semantic business actions

Use the shared shadcn Button variants in all current and future business modules. Prefer outlined contextual actions. Use green `#16a34a` for Create, Activate, Approve and Assign, blue `#2563eb` for Edit, Update and Save, amber `#d97706` for Renew, Restore and Retry, red `#dc2626` for Delete, Deactivate and Revoke, and neutral gray `#64748b` for View, Cancel and Close. Use shared contrast-adjusted theme tokens for text, icons and borders, and for three-dot menu labels and icons under UI-GRID-001. Preserve localized action names, light and dark states, focus, disabled controls and RTL/LTR support. Keep BUG-003 validation feedback visible and programmatically associated with the invalid input. [Policy and manual acceptance](../architecture/UI-GRID-001.md#ui-button-001-semantic-action-colors)

### UI-FORM-001 mandatory business form design

Use shared shadcn/ui components and semantic Tailwind theme tokens for outlined fields with permanent visible labels. Standard single-line controls are 40px high. Use the 44px comfortable variant where appropriate and an 8px control radius. Keep typography, field spacing and responsive layouts consistent. Show required and optional indicators, associated helper text and contextual icons where useful. Give interactive icons accessible names and use text to explain every validation error. Follow BUG-003 for accessible red feedback, UI-BUTTON-001 for semantic actions and UI-GRID-001 for any embedded selector grids.

## 3. Media and delivery

Preserve original image independently; never serve it unnecessarily to tables or catalog. Generate responsive compressed derivatives (WebP/AVIF where supported) via background jobs. Suggested widths: 160 thumbnail, 320 small, 640 medium, 1280 large; retain aspect ratio, never upscale by default. Store originals/variants and product-image associations with metadata, dimensions, storage keys, content type and processing status; validate uploads, size and file content. Local dev storage and S3-compatible production; authorize private downloads. Use Next.js Image responsive sizes, explicit dimensions/aspect ratios, placeholders, lazy loading, priority only for critical above-fold images. Use owner-provided product images only. Prohibit artificial or AI-generated product images and automatic external downloads. Request and track missing files in docs/MEDIA-FILES.md with product identity, filename, resolution, format, destination and usage. Keep workflows usable with a shared placeholder. Preserve originals and require owner approval before deleting existing media. Automatic local derivative processing is permitted.

## 4. Performance and quality

Route-based splitting; lazy-load charts, POS editor and PDF previews where measured useful. Server Components by default, Client Components for interactivity; Suspense for independent sections. Use server-side pagination, bounded results and virtualized selectors when justified. Localize state, stable keys, selective memoization based on profiling, avoid broad context/state updates, target query invalidation; avoid unnecessary parent/child re-renders and full-page refresh. Do not load dashboard bundles on landing. Separate public caches from authenticated data. Test mobile/tablet/desktop, RTL/LTR, light/dark, text wrapping, contrast, focus, images, loading, error recovery and performance. Measure before setting performance budgets; prioritize working initial UI and iterative refactoring.

## 5. Foundation components

Use a single typed ServerDataGrid with configurable columns and filters, server search and sorting in both directions, filtered counts, page sizes of 10, 25, 50 or 100 by default, loading, empty and error states, and manual refresh. Reset to the first page on search or filter changes. Use semantic table headings and a contained horizontal scroll region where columns need more space on small screens. Use logical styles, accessible controls and translated labels in both directions.

UI-GRID-001 is mandatory for current and future DataGrids. Group row action buttons in one shared three-dot menu, with a localized row-specific accessible name, keyboard operation and focus restoration. Expose only available actions and keep existing confirmation dialogs. In the Roles grid, show Persian and English titles as independent columns with the appropriate language and text direction. Keep their empty states separate from the existing localized display-name fallback. [UI-GRID-001](../architecture/UI-GRID-001.md)

NAV-TYPE-D01 reuses the existing MenuType relationships. Render role-assigned items according to their approved MenuType and presentation surface. Keep structural groups, navigation links, contextual actions and dashboard report items distinct. Current server authorization remains mandatory for each route, action and report. [NAV-001 role-menu matrix](../database/ROLE-MENU-MATRIX.md)

NAV-UI-001 applies to current and future menu groups. Use the shared compact horizontal navigation renderer with default-collapsed dropdowns outside document flow, current-page and parent-group states, keyboard and outside-click dismissal, and responsive RTL/LTR placement. Suppress exact duplicate secondary links already present in primary navigation while preserving routes available only in the local workflow. Use server-authorized navigation items and keep independent route, action and report authorization. [NAV-UI-001](../database/ROLE-MENU-MATRIX.md#nav-ui-001-compact-navigation)

The foundation includes local Vazirmatn, light/dark/system preferences and Intl Persian-calendar formatting. The shared Modal and ConfirmDialog use shadcn-style Radix primitives. Confirmation starts with focus on Cancel, restores focus after closing and keeps the draft available when a save fails.

Presentation consumes browser-safe DTOs and shared schemas. Submit confirmed writes through trusted application entry points and let those entry points resolve application services through server composition. Keep repository access, transaction state and token keys behind the server boundary.

Show a small localized indicator in the staff layout while the temporary development identity is active.

Use the Prompt05 fake data marker for temporary dashboard statistics, report calculations and UI code that reads or manages sample business records. Record these sources in `docs/FAKE-DATA-TRACKING.md` so their replacements can be verified against SQL Server before cleanup.

The customer-first order editor uses server-paginated selectors, owner-provided responsive images or the shared missing-image placeholder and central pricing previews. Show debt and stock as warnings during editing. Confirm every save and consequential action. Display expected status stages separately from actual Jalali-dated transition history.

UC-004 shares server-paged queries across Gallery, Grid, List, Data Grid, Quick Sell / POS and Showcase. Persist layout, image size, aspect ratio, fit, density, column count, visible fields and sort independently of the theme. Switching layouts preserves query and draft state.
