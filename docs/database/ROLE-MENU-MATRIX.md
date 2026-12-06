# Default role-menu assignments

NAV-001 uses the [ADR-24 classifications](ADR-24-TYPE-CLASSIFICATION.md). GROUP rows organize visible destinations, MENU rows navigate, and ACTION rows represent permission-aware screen controls.

| Identity              | Staff dashboard | Seller orders                       | Admin orders        | Accounts and RBAC   | Customer dashboard | My Profile |
| --------------------- | --------------- | ----------------------------------- | ------------------- | ------------------- | ------------------ | ---------- |
| Protected Super Admin | Yes             | Current seller eligibility          | Yes                 | Yes                 | —                  | Yes        |
| Admin                 | Yes             | Explicit delegation and eligibility | Yes                 | Explicit delegation | —                  | Yes        |
| Seller                | Yes             | Yes                                 | —                   | Explicit delegation | —                  | Yes        |
| Accountant            | Yes             | —                                   | Explicit delegation | Explicit delegation | —                  | Yes        |
| Customer              | —               | —                                   | —                   | —                   | Yes                | Yes        |

Seed only implemented destinations checked against the source registry. The seller link points to `/staff/orders`. PROFILE-001 provides `/account/profile` as a localized link in the SQL Server-backed staff and customer shells, using their existing access gates. Persisted menu seeds and role assignments are unchanged. The Super Admin flag provides the existing protected staff path, without requiring a synthetic Super Admin role.

ADR-21 labels the any-order destination **Manage Orders**, the own-order staff destination **My Sales**, and the customer dashboard order section **My Orders**. **Sales Records** is reserved for an authorized accountant destination when one is implemented. An identity with several applicable grants may see multiple staff destinations.

Visible links are the union of active compatible role-menu assignments intersected with area, active menu and current action eligibility. A grouped link requires an eligible ancestor chain. Show headings only for visible children. Serialize hierarchy writes and reject cycles and cross-area or cross-classification parents. Delegation requires explicit administration authority and the delegator's current authority over the target roles and actions. Deny self-escalation. Recompute on the next request, invalidate affected request-local caches after writes and audit actor, action, target, result and safe changes. Direct routes and mutations authorize independently.

DASHBOARD-001 adds a planned dashboard-only assignment category to NAV-001. Reuse this role-menu workflow where the protected classification and access contracts permit it. Widget codes never enter the navigation tree and current report authorization and ownership still apply. The assignment inventory and acceptance requirements are tracked under UC-031. [DASHBOARD-001](../use-cases/UC-031-dashboard-items.md)

The NAV-001 impact of ARCH-R01–14, including the proposed My Orders and Total Orders routes, stable route keys, separate authority checks and database classification, is recorded in the existing RBAC-002 crosswalk. This matrix describes the current baseline until an approved rollout. [Architectural impact crosswalk](ADR-24-TYPE-CLASSIFICATION.md#architectural-impact-crosswalk)

## NAV-TYPE-01–03 impact assessment

NAV-TYPE-D01 approves reuse of existing MenuType relationships and typed rendering within NAV-001. The implementation and acceptance checks below remain pending. The design reuses `menu_types` and the required indexed INT `menus.menu_type_id` FK. The physical baseline seeds protected `GROUP`, `MENU`, and `ACTION` rows. The current application shells render code-defined links. Persisted role-menu reads and writes remain a NAV-001 dependency.

Render active, compatible MENU rows as allowed links with an approved route and action. Render GROUP as structural headings only when an eligible descendant exists. Render ACTION as a confirmed contextual control where independently permitted. Retain the proposed DASHBOARD_WIDGET type as a separate dashboard-only reference row subject to NAV-001 approval. Merge current role-menu assignments across active compatible roles, deduplicate by stable code, preserve ordering and ancestor checks, and fail closed on invalid kinds and bindings. Visibility never changes direct route or API authorization. Reuse existing bilingual title/read gates.

No new columns, data types, keys or indexes are required for these behaviors. Existing types remain unchanged. The optional widget type and materialized menu definitions are REFERENCE DATA. Approved menu assignments are RELATIONSHIP DATA. Runtime table access and any guarded assignment operations follow the existing ARCH-R crosswalk and remain approval-gated.

The account extension implements the first scoped persisted ACTION projection through an object-specific read view. `staff.accounts.activateAssisted` is a contextual action on pending staff account details. Its independent Admin RoleMenu link controls visibility. A current RolePermission and the existing staff provisioning grant control authorization. The menu item remains disabled pending the recipient handoff decision. Other NAV-001 surfaces remain on their existing roadmap. [Account extension package](../use-cases/UC-005-account-provisioning.md#offline-implementation-and-isolated-deployment-package)

[Approved wording and requirement traceability](../use-cases/UC-005-account-provisioning.md#owner-approved-decisions)

1. **NAV-TYPE-UAT-01 — NOT RUN.** Verify valid type labels and that inactive or unknown types and malformed field combinations never render.
2. **NAV-TYPE-UAT-02 — NOT RUN.** Verify group pruning, navigation links and contextual actions in their correct surfaces. Only approved dashboard widgets appear in the report surface.
3. **NAV-TYPE-UAT-03 — NOT RUN.** Verify role union, deduplication, revocation, area isolation and denial of direct requests lacking the corresponding action.
