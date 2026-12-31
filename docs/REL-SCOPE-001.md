# REL-SCOPE-001 - Approved v0.1.0-pre.1 release scope

Owner approved the scope on December 24, 2026 under REL-SCOPE-APPROVAL-001. The original assessment was completed December 23, 2026.

## Release boundary

The approved minimum is a controlled pre-production acceptance release for authorized staff and invited test customers. Exercise the existing localized public catalog, secure identity, catalog and customer master data, seller order creation, administrator review, FIFO completion, immutable invoice and authorized customer history. Use approved non-production accounts and data, restricted runtime identities and existing authorization. No production authorization or public availability cutover is conferred by this scope. All deferred business requirements remain in the canonical roadmap.

## Approved baseline counts and allocation

At the December 23 assessment, USE-CASE-INDEX.json and PROJECT-INDEX.json recorded 33 use cases: 5 implemented, 16 partial, 8 planned, 0 in progress and 4 blocked. Canonical remaining count is 28. Inventory acceptance covers the approved slices of UC-011–014; their original broader purchasing/transfer requirements explain their partial status.

| Approved release allocation                                                                                 | Count |
| ----------------------------------------------------------------------------------------------------------- | ----: |
| In-scope use cases (minimum slices)                                                                         |    21 |
| In-scope use cases already marked implemented                                                               |     5 |
| In-scope use cases still partial/planned in the canonical index                                             |    16 |
| Direct new business implementation gaps within that subset                                                  |     4 |
| Other in-scope partial use cases requiring existing-slice completion, integration or readiness verification |    12 |
| Entire use cases deferred beyond pre.1                                                                      |    12 |

These are the approved baseline release scope counts. The canonical 33/5/28 counts and approved scope/status records remain authoritative. Identity/document provider decisions may require narrowly scoped integration work. The four direct feature gaps are product detail UC-003, customer master UC-015, final PDF invoice UC-021 and customer order/invoice history UC-026.

## Mandatory release slices

| Area and use cases                                      | Minimum acceptance boundary                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Public UX — UC-001, UC-002, UC-003, UC-004              | Existing localized home/preferences/catalog plus public published detail with authorized public price and available owner media or placeholder.                                                                                                                                                                                      |
| Identity — UC-005, UC-006, UC-007                       | Verified secure customer/staff onboarding and password/session lifecycle using supported flows, current RBAC, independent authorization, persisted navigation and owner approval. Approved test identities and secure provider/configuration as required; assisted enrollment remains blocked pending its own decision.              |
| Catalog — UC-008, UC-009                                | Already delivered Category, Unit, Product/Variant, compatibility, conversion and Price contracts. Product and Variant lifecycle database deployments complete (audits 385/386); required live verification pending. Use existing supported price lists and current verified pricing rules; defer additional policy-management forms. |
| Supplier and Inventory — UC-011, UC-012, UC-013, UC-014 | Supplier master and accepted Inventory Read/Batch/Adjustment and existing seller allocation/FIFO. Reuse audits 382/383/384 and 98/98 regression; no additional Inventory implementation. Preserve all pending gates.                                                                                                                 |
| Customers — UC-015, UC-025, UC-026                      | Authorized standalone Customer creation and maintenance of existing profile, contact, group and price-list fields; own-profile read; owned visible order history, detail and invoice download.                                                                                                                                       |
| Orders and invoices — UC-018, UC-019, UC-020, UC-021    | Seller and authorized Admin creation/quote/revision, acceptance/submit, current state transitions, cancellation and FIFO completion, immutable pricing/cost/invoice snapshots; final localized PDF generation with retry, authorized download and current invoice numbering rules.                                                   |
| Reports — UC-031                                        | Existing role-scoped order/status dashboard and links, seller-own visibility, Admin/Accountant authorized scopes. Verify current minimum report paths; defer expanded KPI/report configuration.                                                                                                                                      |

The approved implementation order is UC-015, UC-003, UC-021 and UC-026. Resolve approved onboarding/configuration gaps for UC-005/006/007 before claiming release-ready; select permitted staging identity/SMS and job/storage mechanisms, reuse supported flows, and add only necessary integrations after owner approval. Product and Variant lifecycle database deployments are verified; both require outstanding actual SQL and live verification. Verify authorized Admin order creation using existing logic. UC-020 core order fulfillment is within the accepted FIFO scope; loyalty posting remains deferred. No assumption of new stock, reservation, receiving or transfer behavior.

## Deferred beyond pre.1

| Use cases              | Scope                                                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| UC-010                 | Media architecture, upload, derivative job and storage administration. Use existing owner-approved media or placeholder.           |
| UC-016, UC-017         | Outstanding balance/credit maintenance and reliability scoring. Retain existing credit warning behavior without invented balances. |
| UC-022, UC-023, UC-024 | Optional preliminary PDF/share links, post-confirmation amendments, returns and completed-order correction workflows.              |
| UC-027, UC-028, UC-029 | Loyalty/membership/rewards and associated ledger.                                                                                  |
| UC-030, UC-032, UC-033 | Expense administration, advanced profitability and report export.                                                                  |

Also defer sub-slices of included use cases: optional profile extension, address and notes persistence, group administration, unapproved assisted activation, full pricing policy administration, purchasing/PO/receiving/supplier invoices, new allocation/transfer/clearance and independent FIFO redesign, duplicate customer merge and full lifecycle management, extended customer/report configuration and low-stock threshold administration. No existing approved functionality is removed by this proposed stage boundary. No payment processing, customer checkout or accounting system is introduced.

## Release blockers

1. Separate approvals for required architecture, execution artifacts and delivery operations.
2. Delivery 1 PR #26 merged, local runtime integration complete and restricted-runtime verification pending; staging target, credentials, key provisioning, request-source policy and secure account enrollment and OTP delivery require separate approval. No synthetic development authentication or sa runtime in pre-production.
3. Complete UC-015 deployment and verification, live verification of the four completed offline features and approved provider integrations, Product and Variant lifecycle actual SQL and live verification, and outstanding existing workflow authorization/acceptance. Confirm current pricing and numbering policies for the pilot.
4. Preserve all seven Inventory gates explicitly: Delivery 1 security; actual SQL concurrency and rollback; operation-level receipt reconciliation; live API/browser; owner physical central-stock reconciliation; operational readiness; deferred owner UAT. Unknown central quantities remain unknown. Physical business count and public shop availability remain gated, and UAT can occur on the separately approved pre-production target; neither is claimed complete by a controlled test deployment.
5. Integrate the remaining approved scope under [OPT-005](GIT-DECOMPOSE-001.md#opt-005-release-integration). Preserve exact migration bytes, separate approvals and the existing release gates.
6. Apply required consolidated pre-commit documentation, CI format/lint/typecheck/tests/build and applicable E2E, actual environment authorization/rollback/recovery, QA-001/QA-002 applicable security and technical traceability, deployment approval and recovery plan. Do not export credentials, customer data or fixture-only behavior. Known historical ADR-26 tooling assertion failures remain recorded for applicable gate review. Owner UAT remains a separate acceptance gate before operational/production readiness.

The next gate is exact CUSTOMER-MASTER-DEP-01 execution approval. Git delivery approvals remain separate.

## REL-SCOPE-APPROVAL-001

Owner approved the controlled v0.1.0-pre.1 scope for authorized staff and invited test customers, 21 required/12 deferred use cases, UC-010 image management deferred with approved placeholders, PROFILE-002 and media architecture deferred while preserving shared prerequisites, 34 existing mandatory PR groups plus four separate functional PRs. Sequence UC-015, UC-003, UC-021, UC-026; no additional Inventory or Product/Variant lifecycle expansion. Owner UAT after controlled pre-production deployment. Infrastructure, identity providers, staging database configuration, PDF processing and private storage require separate architecture approval.

Delivery 1 PR #26 merged into develop at `9b6dcf797e1debd70a5dcb053965ba7a17b5ee00`; CI passed. No source branch deletion. Runtime integration and verification remain pending. Inventory audits 382/383/384 and lifecycle audits 385/386 remain accepted deployment evidence. 34 existing mandatory groups plus four new functional groups form the 38 required release PRs. Two existing groups are deferred.

## OPT-004 minimum functional delivery

The owner approved REL-FUNCTIONAL-001 and REL-INTEGRATION-001 on December 27, 2026. Follow [minimum functional delivery](master-prompts/Prompt05-Codex-development-workflow.md#opt-004--minimum-functional-delivery). Inventory development is frozen with all seven outstanding gates preserved. PR #26 runtime code is integrated locally. Both application paths rejected the configured owner identity before connection. Live verification requires the two restricted server settings. The next independent delivery group remains `feature/opt-003-parallel-delivery`.

## Minimum Customer master checkpoint

UC-015 minimum scope implemented offline and prepared for separate exact CUSTOMER-MASTER-DEP-01 execution approval. Canonical current inventory: 33 total, 5 implemented, 17 partial, 7 planned, 4 blocked, 28 remaining; the 21/12 approved release allocation remains unchanged. Three direct functional implementation gaps remain (UC-003, UC-021, UC-026). UC-015 deployment, actual SQL/live verification and separate infrastructure/provider architecture remain pending.

## OPT-004 release checkpoint

UC-003 is implemented offline. The current inventory is 33 use cases with six implemented, 17 partial, six planned and four blocked. Of the 21 release use cases, 15 remain outside the implemented status. The two remaining direct functional gaps are UC-021 and UC-026. UC-015 still requires exact deployment approval. See [Product detail](use-cases/UC-003-published-product-detail.md).

## UC-021 checkpoint

The owner approved server-side PDF rendering and private storage. [UC-021](use-cases/UC-021-final-invoice-pdf.md) is implemented offline for staff. Live runtime and production storage verification remain pending. UC-026 is the remaining direct functional gap. Its Customer ownership gate is separate from staff access.

## UC-026 checkpoint

All four direct functional gaps have offline implementations. The current inventory has 33 use cases with seven implemented, 16 partial, six planned and four blocked. Of the 21 release use cases, 14 retain partial status. The remaining work is tracked in the [consolidated release verification checklist](REL-VERIFICATION-001.md). Deployment, integration and owner acceptance remain gated.

## REL-STABILIZATION-001 functional freeze

Owner approved December 28, 2026 under OPT-001 through OPT-004. Freeze v0.1.0-pre.1 functional development. Allow only release-blocking fixes, required integration, approved migration deployment, security and data-integrity corrections and essential staging configuration. Preserve deferred scope and all separate approvals.

REL-STABILIZATION-002 confirms database deployment completion for all four direct functional gaps. Customer activation and live checks await owner changes to both restricted connection settings and successful runtime verification. Owner UAT remains deferred.

The four direct functional gaps are complete offline. CUSTOMER-MASTER-DEP-01 deployed under audit 387 on December 28, 2026. Restricted runtime verification remains the next activation gate. Owner accepted offline UC-015 11/11, UC-003 26/26, UC-021 17/17 and UC-026 17/17. Retained restricted runtime offline 42/42, Inventory 98/98 and lifecycle 133/133. No accepted tests rerun. Use Node 22 for application verification. Reopen only affected evidence after a change. The [consolidated verification record](REL-VERIFICATION-001.md) governs readiness and owner acceptance.

## OPT-005 delivery update

The owner approved one consolidated PR for the remaining 32 groups on December 31, 2026. The prior 38-group release allocation remains the scope baseline. Six groups are already integrated and two are deferred. The functional and Inventory freezes remain active.
