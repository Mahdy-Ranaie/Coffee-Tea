# UC-015 — Minimum Customer master management

Status December 28, 2026. The owner-approved minimum slice under REL-SCOPE-APPROVAL-001 is implemented offline and deployed under audit 387. Restricted runtime and live verification remain pending.

## Approved decisions

| Decision            | Owner-approved rule                                                                                                                                                                                                                                                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CUSTOMER-MASTER-D01 | Independent `customers.read`, `customers.create` and `customers.update` initially granted only to Admin role 201. Existing Super Admin authority and Seller, Accountant, order selector and customer portal projections retained.                                                                                                             |
| CUSTOMER-MASTER-D02 | Standalone active Customer creation uses the existing generated `PF-<request-id>` immutable unique code, database identity and normalized mobile. No credential, account association, portal access or new lifecycle state. Existing UC-005 provisioning is unchanged and shares the exclusive guarded boundary and normalized mobile lookup. |
| CUSTOMER-MASTER-D03 | Maintain existing name, nullable business name, normalized contact mobile for unlinked Customers, existing group label and existing price-list association. Linked-account mobile and status remain exclusively under existing workflows. Preserve pricing precedence, fixed-customer prices and all saved order/invoice snapshots.           |

Use the existing individual/Retail/retail defaults for standalone creation; existing individual and business types are accepted at creation, with type and status immutable through this feature. Group and price list must already exist, with exact stored group spelling. No group administration, additional address/contact/note tables, duplicate merge or archive/restore. Existing legacy linked contact mismatches remain untouched.

The owner reconfirmed Option 1 (CUSTOMER-MASTER-D03) on December 27, 2026. A metadata edit omits an unchanged mobile, including a legacy national-format value. Only a changed, unlinked mobile is normalized and validated. Clearing a populated mobile fails validation.

## API and UI

- `/staff/customers` is independently authorized and enabled only after verified deployment and restricted runtime configuration. The existing staff shell adds its current-grant navigation link.
- `GET /api/v1/staff/customers` returns a bounded page with allowlisted search, status filter and stable sorting, the existing Customer metadata and a canonical binary expected-state digest. `GET /api/v1/staff/customers/options` provides paginated existing groups and price lists. Account credentials, debt, credit, offers and history are excluded.
- `POST /api/v1/staff/customers` creates a standalone record. `PATCH /api/v1/staff/customers/[id]` edits approved existing columns. The trusted route enforces read plus independent mutation authority, origin, strict 4096-byte payload, server validation and session binding. SQL revalidates current grants, references and expected state under the exclusive shared authorization boundary and serializable transaction.
- The shared ServerDataGrid and ConfirmDialog retain filters and entered values on failure. A successful save refreshes the Customer master, association options and staff order customer selector. The screen remains unavailable until security and deployment gates pass.

## Technical verification and pending acceptance

December 28, 2026. CUSTOMER-MASTER-DEP-01 applied once on ProductFlow_Dev under audit 387. All 51 pins matched before and after. Owner, TLS, quiescence, audit 386 and recovery 4019 passed. PRE 2/2, POST 3/3, both CHECKDB checks and COPY_ONLY CHECKSUM backups 4020 and 4021 with VERIFYONLY passed. All 21 business digests matched. The 48 tables, 335 columns, indexes, SQL users and roles stayed unchanged. Verified 24 prior and 26 final module hashes, receipt IDs 53 and 54 with a trusted CHECK and zero differences, and no Customer operation receipts. Three permissions and actions, three Admin 201 assignments, four REST bindings and two scoped EXECUTEs reconciled. Restricted grants increased from 129 to 131. Customer activation, live API and browser checks, SQL concurrency, rollback and operation receipt verification await restricted runtime verification. Owner UAT remains deferred.

REL-FUNCTIONAL-001 focused verification passed 11/11 Customer tests. The added test checks malformed group and price-list inputs before dispatch and redacted HTTP 409 responses for mocked guarded conflicts. Static SQL checks cover duplicate mobile and code guards, existing group and price-list validation and exclusion of the current record from duplicate detection. Actual database mutation and concurrency checks remain gated.

The physical inspection confirmed 17 existing Customers, two group labels, two price lists, five linked accounts, zero normalized duplicates, two legacy linked mobile mismatches, four restrictive incoming FKs and the existing price-list FK. The read-only canonical state projection produced 17/17 hashes; actual read-only deployment preparation confirmed all 21 business digests, exact 129 restricted grants and the existing receipt allowlist. No Customer or other business records were modified. See [Customer deployment package](../migrations/drafts/CUSTOMER-MASTER-DEPLOYMENT.md).

1. CUSTOMER-MASTER-AC-01 — NOT RUN online. Verify authorized Admin/Super Admin list and independent create/update grants, and denial for roles without those grants.
2. CUSTOMER-MASTER-AC-02 — NOT RUN online. Create a disposable standalone Customer, verify immutable identity, normalized mobile, default values and no associated account, and reject concurrent duplicate creation and account provisioning races.
3. CUSTOMER-MASTER-AC-03 — NOT RUN online. Confirm metadata, group and price-list updates, stale-state rejection, linked mobile/status protection and preservation of existing fixed prices and historical snapshots.
4. CUSTOMER-MASTER-AC-04 — NOT RUN online. Exercise acknowledgement loss, guarded receipt/audit reconciliation, rejection rollback and concurrent authorization changes through authorized disposable verification data.
5. CUSTOMER-MASTER-AC-05 — NOT RUN online. Verify confirmation cancellation, retained draft on rejection, targeted grid refresh, bounded selectors, missing grants and unavailable, empty and error states in all supported locales.

Owner UAT is deferred to controlled pre-production. The full canonical UC-015 remains partial because addresses, notes, group administration, duplicate merge and archive/restore are deferred. Dedicated `feature/customer-master` targets `develop` under OPT-003. The single execution approval has been used. Git delivery requires separate approvals.
