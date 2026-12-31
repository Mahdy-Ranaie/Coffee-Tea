# UI-GRID-001 — Roles title columns and row actions

Approved December 6, 2026. Applies to current and future ServerDataGrid tables.

## Requirements

- The Roles grid shows separate Persian and English title columns from the existing authorized role projection. Each cell shows its own value or the empty marker. The existing display-name column retains its locale fallback and sort. The title columns are display-only and require the existing title-read setting for data.
- Use one shared three-dot menu for all row action buttons. Give the trigger a localized accessible name that identifies the row. Show only actions available for the row and its current actor. Omit the trigger when a row has no available actions. Keep links that are the row's displayed identifying value and selection fields in their existing cells.
- Preserve existing server authorization, consequential-action confirmations, localized input and error feedback, and grid search, filters, sorting, counts and pagination. Keep the approved STRING-NORM-001 application validation sequence and BUG-003 correction guidance.

The shared menu covers role and permission editing and deactivation, assignment navigation and revocation, the existing Super Admin control, customer selection, and product addition in the seller catalog DataGrid. Catalog card and quick-sell actions retain their layout and behavior.

## Shared refresh policy

Shared grids fetch on initial load and when the query key changes. The 15-second stale window and stale-data revalidation on remount and reconnect still apply. Focus refetch requires an explicit grid opt-in. No current grid polls. Any future polling exception requires an explicit business freshness requirement and an approved scope and cadence.

Use the existing **Refresh** control to load the current query, including cross-session Orders changes. Confirmed mutations invalidate the affected query families. Retain the current filters, search, sort and page during refresh. Continue passing AbortSignal to grid requests so obsolete reads can be cancelled.

## Automated verification

December 6, 2026 verification passed 34 focused unit and integration tests and five Chrome fixture scenarios across the initial run and targeted retries. The retry covered grant revocation and the complete order workflow after initial timeouts during sign-in and order-detail navigation. Role title cells used fixture API values. The SQL projection tests covered both title-reading modes offline. TypeScript, ESLint, formatting, TypeDoc and the documentation indexes passed.

The December 14 scoped review reused that evidence. Twelve affected rendering tests passed, including menu omission for empty actions and the account-detail authorization cases. The owner separately verified keyboard dismissal and message announcements in the checklist below.

## UI-MESSAGE-001 in grid workflows

Apply the recorded localized warning behavior and the existing BUG-003 feedback rules to affected grids and dialogs. Keep successful changes in a polite status region. Announce failed confirmation in the open dialog, retain the input and allow retry. A stock warning reports the affected quantities without blocking a successful order confirmation. Use text and the existing semantic tokens to distinguish these outcomes. The shared confirmation dialog and affected authorization and account forms keep their announcement regions present before the message changes. [Order warning behavior](../use-cases/UC-020-review-fulfill-orders.md)

The shared row menu explicitly restores focus to its trigger when Escape closes it from an action. This applies to Roles, Permissions, Assignments and the existing customer and product selectors. The action list and authorization checks retain their current scope.

## Consolidated owner acceptance

Use the approved test environment and synthetic records. Record browser observations here separately from automated results. Owner confirmation is required after all applicable checks pass.

1. **UI-GRID-UAT-01 — PASS.** In the title-enabled test environment, open `/staff/settings/roles` and check a role with both titles, a role with one title and a role with neither. The two columns show their own values or an empty marker, while the existing display name follows the active locale. Change among English, Persian and Arabic. Column headings localize and each title retains its reading direction.
2. **UI-GRID-UAT-02 — PASS.** On `/staff/settings/roles` and `/staff/settings/permissions`, use the keyboard to open a row's action menu, Tab to an action and dismiss with Escape. Check focus returns to the trigger. Choose deactivation on an eligible synthetic row, cancel in the dialog and verify its status is unchanged. Check a restricted account or row exposes only its permitted actions.
3. **UI-GRID-UAT-03 — PASS.** On `/staff/settings/assignments`, open the menu for an eligible synthetic assignment, confirm a previously authorized revocation and check that the row refreshes without an available revoke action. Verify a read-only registry and audit grid offer no mutation controls.
4. **UI-GRID-UAT-04 — PASS.** On `/staff/orders/create`, select a customer through the row menu. Switch the product selector to Data Grid and add a variant through its row menu. The draft uses the existing unit, quantity and pricing rules. Check search, sorting and pagination still return the expected rows.
5. **UI-GRID-UAT-05 — PASS.** On `/staff/settings/roles`, open Edit through the row menu. Try a whitespace-only display name, then correct it to a mixed-case name and review. Validation identifies the field without erasing the draft. The authorized save persists the normalized value, and other grid state remains available.
6. **UI-MESSAGE-UAT-01 — PASS.** In Roles or Permissions, trigger an expected confirmation failure with an approved synthetic record. The dialog stays open, announces localized error text and retains the draft. Correct and save. The success message is announced in the page and the grid retains its query state. Check English and either Persian or Arabic.
7. **UI-MESSAGE-UAT-02 — PASS.** Use an accepted pending synthetic order with insufficient allocation to verify the warning presentation from ORDER-STOCK-001. The successful confirmation shows localized product and quantity details as a warning. A subsequent blocked completion still shows an error. Reuse the business acceptance evidence for ORDER-STOCK-001 and record this check only for the message presentation.

The owner accepted UI-GRID-001 and UI-MESSAGE-001 on December 14, 2026 and confirmed all seven checks passed.

## UI-BUTTON-001 semantic action colors

The existing Roles and Permissions forms now use the UI-FORM-001 outlined fields and localized optional indicators. Invalid submissions display a red correction linked to the invalid field and retain the draft. The existing semantic controls and confirmation flow still apply. Thirteen focused multilingual role-write and semantic-button tests, TypeScript and scoped ESLint passed. The owner confirmed the scoped Roles edit flow under UI-GRID-UAT-05. The separate UI-BUTTON-001 checklist retains its existing results.

Use the shared shadcn Button variants for current and future business actions. Match the intent of each action and keep its localized label. Use the same theme token for its label, currentColor icon and outlined border, and apply that token to the corresponding three-dot item and confirmation. Base colors are adjusted for readability on light and dark surfaces. BUG-003 field errors keep their own destructive feedback token.

| Variant    | Base color | Actions                           |
| ---------- | ---------- | --------------------------------- |
| `positive` | `#16a34a`  | Create, Activate, Approve, Assign |
| `update`   | `#2563eb`  | Edit, Update, Save                |
| `recover`  | `#d97706`  | Renew, Restore, Retry             |
| `remove`   | `#dc2626`  | Delete, Deactivate, Revoke        |
| `neutral`  | `#64748b`  | View, Cancel, Close               |

### UI-BUTTON-001 automated evidence

Seven focused tests passed on December 6, 2026. They check the five approved base colors against a 4.5:1 text contrast threshold on the configured card and hover surfaces, native disabled behavior, and shared color and label rendering for three-dot items.

### UI-BUTTON-001 manual acceptance

Use the approved test environment and synthetic records. Record each result separately from automated evidence. Owner confirmation is required after all applicable checks pass.

1. **UI-BUTTON-UAT-01 — NOT RUN.** On `/staff/settings/roles` and `/staff/settings/assignments`, check green Create and Assign, blue Edit, and red Deactivate and Revoke. Menu labels and any icons match their action. Labels remain readable and restricted actions remain unavailable.
2. **UI-BUTTON-UAT-02 — NOT RUN.** On eligible account detail pages under `/staff/settings/accounts`, check amber Renew, green Reactivate, blue Update and red Deactivate. Check neutral Cancel in the dialog and verify cancellation leaves the record unchanged.
3. **UI-BUTTON-UAT-03 — NOT RUN.** In light and dark mode, keyboard-test menus and dialogs in English and Persian or Arabic. Confirm visible focus, hover and disabled states, logical alignment, readable action names and focus return.
4. **UI-BUTTON-UAT-04 — NOT RUN.** Submit an invalid role edit and verify actionable BUG-003 feedback preserves the draft. Correct it and verify the blue Save or Update action requires confirmation.
