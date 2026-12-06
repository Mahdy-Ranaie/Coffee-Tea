# UI-GRID-001 — Roles title columns and row actions

Approved December 6, 2026. Applies to current and future ServerDataGrid tables.

## Requirements

- The Roles grid shows separate Persian and English title columns from the existing authorized role projection. Each cell shows its own value or the empty marker. The existing display-name column retains its locale fallback and sort. The title columns are display-only and require the existing title-read setting for data.
- Use one shared three-dot menu for all row action buttons. Give the trigger a localized accessible name that identifies the row. Show only actions available for the row and its current actor. Omit the trigger when a row has no available actions. Keep links that are the row's displayed identifying value and selection fields in their existing cells.
- Preserve existing server authorization, consequential-action confirmations, localized input and error feedback, and grid search, filters, sorting, counts and pagination. Keep the approved STRING-NORM-001 application validation sequence and BUG-003 correction guidance.

The shared menu covers role and permission editing and deactivation, assignment navigation and revocation, the existing Super Admin control, customer selection, and product addition in the seller catalog DataGrid. Catalog card and quick-sell actions retain their layout and behavior.

## Automated verification

December 6, 2026 verification passed 34 focused unit and integration tests and five Chrome fixture scenarios across the initial run and targeted retries. The retry covered grant revocation and the complete order workflow after initial timeouts during sign-in and order-detail navigation. Role title cells used fixture API values. The SQL projection tests covered both title-reading modes offline. TypeScript, ESLint, formatting, TypeDoc and the documentation indexes passed.

## Manual acceptance

Use the approved test environment and synthetic records. Record browser observations here separately from automated results. Owner confirmation is required after all applicable checks pass.

1. **UI-GRID-UAT-01 — NOT RUN.** In the title-enabled test environment, open `/staff/settings/roles` and check a role with both titles, a role with one title and a role with neither. The two columns show their own values or an empty marker, while the existing display name follows the active locale. Change among English, Persian and Arabic. Column headings localize and each title retains its reading direction.
2. **UI-GRID-UAT-02 — NOT RUN.** On `/staff/settings/roles` and `/staff/settings/permissions`, use the keyboard to open a row's action menu, Tab to an action and dismiss with Escape. Check focus returns to the trigger. Choose deactivation on an eligible synthetic row, cancel in the dialog and verify its status is unchanged. Check a restricted account or row exposes only its permitted actions.
3. **UI-GRID-UAT-03 — NOT RUN.** On `/staff/settings/assignments`, open the menu for an eligible synthetic assignment, confirm a previously authorized revocation and check that the row refreshes without an available revoke action. Verify a read-only registry and audit grid offer no mutation controls.
4. **UI-GRID-UAT-04 — NOT RUN.** On `/staff/orders/create`, select a customer through the row menu. Switch the product selector to Data Grid and add a variant through its row menu. The draft uses the existing unit, quantity and pricing rules. Check search, sorting and pagination still return the expected rows.
5. **UI-GRID-UAT-05 — NOT RUN.** On `/staff/settings/roles`, open Edit through the row menu. Try a whitespace-only display name, then correct it to a mixed-case name and review. Validation identifies the field without erasing the draft. The authorized save persists the normalized value, and other grid state remains available.

Owner confirmation pending.

## UI-BUTTON-001 semantic action colors

The existing Roles and Permissions forms now use the UI-FORM-001 outlined fields and localized optional indicators. Invalid submissions display a red correction linked to the invalid field and retain the draft. The existing semantic controls and confirmation flow still apply. Thirteen focused multilingual role-write and semantic-button tests, TypeScript and scoped ESLint passed. Verify the form changes under UI-GRID-UAT-05. Browser acceptance remains pending.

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
