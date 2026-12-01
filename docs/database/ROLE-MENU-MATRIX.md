# Default role-menu assignments

NAV-001 uses the [ADR-24 classifications](ADR-24-TYPE-CLASSIFICATION.md). GROUP rows organize visible destinations, MENU rows navigate, and ACTION rows represent permission-aware screen controls.

| Identity              | Staff dashboard | Seller orders                       | Admin orders        | Accounts and RBAC   | Customer dashboard | My Profile |
| --------------------- | --------------- | ----------------------------------- | ------------------- | ------------------- | ------------------ | ---------- |
| Protected Super Admin | Yes             | Current seller eligibility          | Yes                 | Yes                 | —                  | Planned    |
| Admin                 | Yes             | Explicit delegation and eligibility | Yes                 | Explicit delegation | —                  | Planned    |
| Seller                | Yes             | Yes                                 | —                   | Explicit delegation | —                  | Planned    |
| Accountant            | Yes             | —                                   | Explicit delegation | Explicit delegation | —                  | Planned    |
| Customer              | —               | —                                   | —                   | —                   | Yes                | Planned    |

Seed only implemented destinations checked against the source registry. The seller link points to `/staff/orders`; customer history and My Profile have no executable menu seed until implemented. The Super Admin flag provides the existing protected staff path, without requiring a synthetic Super Admin role.

ADR-21 labels the any-order destination **Manage Orders**, the own-order staff destination **My Sales**, and the customer dashboard order section **My Orders**. **Sales Records** is reserved for an authorized accountant destination when one is implemented. An identity with several applicable grants may see multiple staff destinations.

Visible links are the union of active compatible role-menu assignments intersected with area, active menu and current action eligibility. A grouped link requires an eligible ancestor chain. Show headings only for visible children. Serialize hierarchy writes and reject cycles and cross-area or cross-classification parents. Delegation requires explicit administration authority and the delegator's current authority over the target roles and actions. Deny self-escalation. Recompute on the next request, invalidate affected request-local caches after writes and audit actor, action, target, result and safe changes. Direct routes and mutations authorize independently.
