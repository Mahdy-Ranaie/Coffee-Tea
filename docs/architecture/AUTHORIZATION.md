# Dynamic authorization

## Identity and grants

UC-006 verifies the browser session and supplies the account ID. `AuthorizationService` resolves that account against current classified data and validates the complete action mapping. An active compatible role contributes its active permission grants. Revoked relationships and inactive roles or permissions contribute no grants. The provider rejects inconsistent assignments and unavailable mappings. The authorization context stays on the server. It contains the current account and the actions the account can execute.

The source registry in `src/application/services/authorization-actions.ts` lists the codes for implemented operations and each required permission and classification. The local initializer synchronizes the mappings from those definitions, validates them and retains the synchronization event in audit. Settings can inspect the registry. An inactive mapping or required permission causes the associated action to fail closed. Mapped permissions are protected from deactivation.

Guests use the existing public catalog policy. The development Admin role grants cross-seller viewing and fulfillment actions. The Seller role grants seller order creation and access to owned orders and allocated inventory. Existing Admin-only accounts need explicit seller-order delegation. Accountant retains the staff dashboard and public catalog. The Customer role grants the verified owner profile and order summaries. Administrative grants require explicit delegation. The development administrator fixture retains its existing Admin and Seller roles and protected Super Admin flag.

## Protected operations

The server recomputes grants for each protected operation. React can share the trusted identity within a render, while grant evaluations use a fresh committed snapshot. Existing sessions see changes on their next protected operation. Staff pages and direct API requests enforce their own action. Navigation and action controls use the same server authorization decisions.

The order service checks individual transition grants, draft ownership, seller scope, revision and acceptance. Allocations govern stock checks and FIFO completion. An invoice download requires a separate grant and the applicable order scope. Public and customer responses use explicit audience projections. Customer summaries exclude costs, staff notes, debt and reliability. Order and catalog endpoints keep FIFO costs and profit calculations inside the server. Customer-facing catalog sorting excludes exact stock.

## Administration and audit

The protected Super Admin flag belongs to active staff accounts. A current Super Admin bypasses ordinary grants after the account, action and mapping checks. Specialized resource and workflow rules still apply. The flag operation requires the current flag, targets active staff and serializes the last-active-Super-Admin check with the write. UC-005 shares the invariant and serialization boundary. Remove the flag through the protected UC-007 operation before deactivating a flagged account. [Account provisioning](ACCOUNT-PROVISIONING.md)

Delegated administrators operate within their effective grant scope. The service rejects changes to their own account or attached roles and grants they lack. Only Super Admin can delegate grant administration or change the grants of another grant administrator. This closes indirect paths through a second delegator. Role-level operations account for every holder. Stable codes, account classifications and protected action mappings are immutable from settings. Deactivation and revocation retain historical references.

Browser writes require the trusted origin, bounded JSON and strict action-specific validation. The Unit of Work re-resolves the session and evaluates current permissions after acquiring the write boundary. The change and success audit commit together. Verified rejected changes record the action, actor and redacted failure code after rollback. Audit uses projected settings data and excludes credentials, raw tokens and mobile numbers. Audit review is independently authorized and read-only.

## Development persistence

The process store starts from existing synthetic account and role IDs. Settings changes and retained audit reset with the process. Production requires approved SQL Server adapters, cross-process transactional enforcement, auditing retention decisions and production verification. [SQL Server design draft](../migrations/drafts/0010_dynamic_rbac_draft.sql)
