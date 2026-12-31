# UC-026 Customer order history

The minimum read-only release feature is implemented offline. Delivery is reserved for `feature/customer-order-history` targeting `develop`.

## Access and visibility

The dashboard links to `/customer/orders`. The grid requests `GET /api/v1/customer/orders` with bounded pages, order-number search, a status filter and stable sorting. The default is ten orders, newest first, with the external UUID as a tie-breaker. Each number opens `/customer/orders/[id]`.

The server resolves the current session, active customer association and existing `customer.dashboard` action on each page and API request. No customer ID or storage key is accepted. Missing sessions redirect to login on pages and receive 401 on API calls. Forbidden accounts receive 403 on API calls. Invalid, foreign, hidden and missing orders use the unavailable response.

The list and detail share dashboard visibility. Drafts are private. Pending orders require acceptance of the current revision. Confirmed, processing, ready and completed orders remain visible. Cancellation preserves visibility only for previously exposed orders.

## Saved values and downloads

Details use the saved revision and ordered line snapshots. The display includes the order number, Jalali date, status, product and variant names, SKU, quantity, selling unit, price, line discount and saved totals. For completed orders, the final invoice totals take precedence. No catalog repricing occurs. The customer projection excludes staff notes, internal costs, suppliers and pricing sources.

`GET /api/v1/customer/orders/[id]/invoice` checks the active owner, completed status and final snapshot before invoking UC-021 private PDF delivery. Each request checks ownership before storage access. The response is a private, uncached attachment. The staff JSON and PDF contracts retain their own grant.

No schema change, migration or new permission is required. Each SQL repository operation issues one parameterized statement. History applies the same authorized predicates to its count and ordered page. Detail reads one row per saved line. Invoice access loads the final snapshot alone.

## Verification

- UC-026-AC-01 PASS offline. Verified scoped results, empty history, stable second page, filtered counts, invalid inputs and draft exclusion.
- UC-026-AC-02 PASS offline. Verified saved line and final totals, hidden staff fields, invalid and foreign detail URLs and inconsistent snapshot rejection.
- UC-026-AC-03 PASS offline. Verified eligible PDF delivery through the authorized boundary, rejected missing sessions, revoked grants, foreign customers, arbitrary keys and nonfinal invoices. Preserved staff downloads. Reused UC-021 rendering evidence.
- UC-026-AC-04 PENDING. Verify real SQL, browser navigation, session switching, loading, empty and error recovery and private downloads after restricted runtime configuration.

Node 22.15.0 passed 15 focused order and HTTP tests and two additional targeted tests. SQL checks used captured statements and synthetic rows. Owner UAT remains deferred.
