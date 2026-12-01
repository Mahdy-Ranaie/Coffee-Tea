# Prompt03 — Homepage and application layouts

Product Flow | Specification v0.0.4 | 2026-12-01 | Customer order visibility and navigation

## 1. Initial experience

Root / is a small entry page, not a marketing homepage or embedded catalog. Show Product Flow identity, brief shop information, language/theme controls, Customer and Staff entry choices and minimal contact/about links if supplied. Customer selection leads to public catalog or customer sign-in; Staff selection leads to staff sign-in/dashboard. Role selection is navigation only, never authorization. Use Next.js App Router under src/app; root layout and globals, with separate public/auth/customer/staff layouts. Do not load staff-only libraries on public landing. Start with functional minimal UI then refine.

## 2. Public and authentication pages

The shared root header exposes localized language, display mode and content color controls. Persist the display mode and content color independently. Apply the selected palette and document direction on the server across the public, authentication, customer and staff layouts.

/catalog: public catalog with search, category filters, sorting, responsive optimized images, configured public price list and availability status. /catalog/[id]: public product detail. No private cost, exact stock, checkout or order creation. /auth/login: mobile+password or mobile+OTP, password recovery using verified OTP, shared authentication. Customers can self-register; staff creation restricted. Verify authorization and account status server-side; route names or navigation choices do not grant access.

Keep the primary sign-in panel focused on authentication. Customer registration at `/auth/register` and pending-account activation at `/auth/activate` remain independently accessible without a signed-in session. After sign-in, show account management navigation and actions according to current server-side permissions.

## 3. Customer experience

/customer/dashboard, /customer/orders, /customer/orders/[id], /customer/club: own profile (read-only), orders, invoices, memberships, points and rewards. Authenticated ownership checks on all data and downloads. /share/orders/[token]: expiring, revocable, high-entropy token stored hashed, bound to customer and fixed order revision; require login and ownership verification; read-only preview with no internal costs, reliability, debt or staff notes. No public token-only access; invalidate old links after significant changes; seller records acceptance outside the customer workflow. No automatic customer notifications, online ordering or payments.

Customer order visibility requires verified ownership. Hide drafts, show accepted submitted pending orders and confirmed through completed orders, and retain visibility of cancelled orders previously exposed. Staff links use contextual sales or management labels and current permissions.

## 4. Staff experience

/staff/dashboard: permission-based widgets, date filters and drill-down. /staff/orders: standard and POS entry, registered customer selection, debt warnings without blocking, optional customer offer toggle off by default, preview PDF download and secure share link, acceptance capture, status history, controlled amendments and final offer/completion by authorized users. /staff/products: categories, variants, units, price lists and optimized media. /staff/inventory: purchases, receipts, batches, seller allocations, returns and stock history. /staff/customers: profiles, groups, notes, debts, reliability and club; /staff/reports: filtered authorized reports/exports; /staff/settings: roles, permissions, actions, configurations. Route names are initial design conventions, not implemented endpoints.

## 5. Interaction and document behavior

Use reusable confirmation and form standards in Prompt02 and Prompt05. On mutations update affected rows/widgets and queries without browser reload; maintain filters, scroll and entered values where appropriate. Generate preliminary PDF only on request from saved revision, visibly mark not final. Confirmed invoice snapshot is saved; final invoice immutable on completion, final PDF generated/stored asynchronously and downloadable when ready. Use Persian-compatible PDF fonts with proper shaping, Jalali dates and IRR totals; never disclose internal costs on customer documents. Show generation status and safe retry. Test access, responsive navigation, role-specific screens, RTL/LTR and loading/error/empty states.

## 6. Foundation route status

The public catalog is browsable with public selling prices. In enabled loopback development the sign-in route accepts manually entered mobile numbers and passwords or verified one-time codes. It also links to recovery, registration and activation. The sign-in form starts with empty credentials and exposes no identity or role selector. Customer sessions open their own dashboard with a read-only profile and recent visible order and invoice summaries. Staff sessions open the staff dashboard with role-gated actions. Switching accounts requires a credential sign-in. Production denies synthetic sessions while live sign-in remains pending.

Seller orders use `/staff/orders`, `/staff/orders/create`, `/staff/orders/[id]` and `/staff/orders/[id]/edit`. The dashboard links its own status counts to the corresponding list filter. Administrators use `/staff/admin/orders` to find drafts and manage transitions within their permissions. Final invoice snapshots are downloadable as JSON in the local workflow. PDF and secure review links are deferred.

Only public synthetic data is available in the demo and versioned endpoint. The demo edits the name of a single sample record for the current browser for one hour. Navigation grants no permissions.

The demo Server Component, REST route and Server Action use the same composed application service. The sign-in shell will consume typed password and OTP workflows in Milestone 03. The isolated RS256 adapter is currently exercised by automated tests.

Mark the source paths that provide or consume the synthetic demo records and temporary staff identity. Track those paths and their planned replacements in `docs/FAKE-DATA-TRACKING.md`.

The seller editor embeds UC-004. Customer presentation opens separately in the same seller session and uses a server allowlist for product descriptions, variants, selling prices and coarse availability.
