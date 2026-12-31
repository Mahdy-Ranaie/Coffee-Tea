# v0.1.0-pre.1 consolidated release verification

The owner accepted the four offline implementations and froze functional scope under [REL-STABILIZATION-001](REL-SCOPE-001.md#rel-stabilization-001-functional-freeze). The controlled release is for authorized staff and invited test customers. Each unchecked item requires evidence before the corresponding gate closes.

## Release gates

| Gate                   | Current evidence                                                                                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offline implementation | Owner accepted all four required feature slices.                                                                                                                              |
| Database deployment    | Supplier 333, Inventory 382 to 384 and lifecycle 385 to 386 accepted. UC-015 deployed under audit 387. UC-003, UC-021 and UC-026 require no migration.                        |
| Live verification      | Supplier closure retained. Restricted runtime and outstanding actual SQL, API and browser checks remain pending. Synthetic and mocked results count only as offline evidence. |
| Operational readiness  | Pending staging approval, release candidate checks and stock reconciliation.                                                                                                  |
| Owner acceptance       | Offline acceptance recorded. Release UAT follows authorized controlled deployment.                                                                                            |

## Accepted evidence

- [x] Reuse Supplier closure 333, Inventory audits 382 to 384 and 98/98 regression, and lifecycle audits 385 and 386 with 133/133 regression.
- [x] Retain UC-015 11/11, UC-003 26/26, UC-021 17/17, UC-026 17/17 and restricted-runtime offline 42/42. Reuse these results until an affected change warrants a retest.
- [x] PR #26 merged. The restricted connection code is integrated locally. Both owner URLs failed closed. Governance commit 10f801478c42d35285c51ca9afacd23699ba9c3b merged in PR #27.
- [x] Verified all 51 SHA-256 pins, including 48 predecessors and the three [Customer artifacts](migrations/drafts/CUSTOMER-MASTER-DEPLOYMENT.md). All three matched the runbook before and after execution.

- [x] OPT-005 offline consolidation on Node 22.15.0 passed 518 tests, 27 tooling checks, the production build and fixture isolation. The release candidate still requires CI and live gates.

## Runtime and integration

- [ ] Blocked until the owner privately supplies `PRODUCT_FLOW_DB_RUNTIME_URL` for `ProductFlow_App` and `PRODUCT_FLOW_DB_GUARDED_WRITER_URL` for `ProductFlow_GuardedWriter`. Restart only after configuration changes. Verify ProductFlow_Dev, authenticated runtime and guarded identities, TLS and certificate validation, least privilege, direct-write denials, guarded execution and absence of privileged fallback.
- [x] REL-STABILIZATION-002. All required database deployments for UC-015, UC-003, UC-021 and UC-026 are complete. Only UC-015 required a migration. Functional and Inventory development remain frozen. Owner accepted CUSTOMER-MASTER-DEP-01 audit 387, recovery backups 4020 and 4021, artifact integrity 51/51, PRE 2/2, POST 3/3, module integrity 26/26, business digests 21/21, 131 restricted grants, unchanged 48 tables and 335 columns and receipt IDs 53 and 54. Dependency 386, recovery 4019, CHECKDB and both backup checksum verifications passed.
- [ ] After restricted runtime verification, enable Customer master and verify authorization, account lifecycle isolation, concurrency, rollback, operation receipts and live API/browser behavior.
- [ ] Run outstanding API and browser checks with authorized disposable records. Verify Supplier access under the restricted runtime and retain closed evidence. Complete Inventory and lifecycle concurrency, rollback, operation receipts, audit, preservation and cleanup.
- [ ] Verify public detail, staff final invoice and customer history with distinct sessions. Check pagination, visibility, stale or revoked access, direct URL denial, published content, authorized prices, PDF retry and private storage. Reject all cross-customer reads and downloads.
- [ ] Preserve the Inventory freeze. Keep the runtime, actual SQL concurrency and rollback, operation receipt, live API and browser, physical reconciliation, operational readiness and owner UAT gates tracked separately. Unknown central quantities remain unreconciled. Require verified physical evidence and separate approval before registering opening balances. Keep public availability cutover disabled.

## Delivery and controlled deployment

- [x] PRs #26–31 are integrated. Preserve the original owner decisions and recorded merge chronology.
- [ ] The owner will commit and push the verified [OPT-005 package](GIT-DECOMPOSE-001.md#opt-005-release-integration), create one PR targeting develop and verify the exact revisions and CI before merging. DOCX visual inspection remains pending.
- [ ] Obtain separate approval for staging hosting, the target database and its certificate trust, restricted service identities, identity provider, OTP and invited test-user enrollment. Approve a private S3-compatible bucket and scoped service access. Verify sandboxed Chromium, embedded fonts, conditional writes and authorized retrieval. Keep credentials and synthetic authentication outside the deployment.
- [ ] Use supported Node 22 for application verification. Use the consolidated evidence for the verified revision. Complete mandatory CI, applicable browser checks and recovery readiness. Resolve applicable historical tooling failures and verify release artifact provenance.
- [ ] With approved test data, exercise staff sign-in, customer selection, product and unit selection, price resolution, order submission, confirmation, eligible FIFO completion, final invoice and customer-owned history. Confirm historical costs and snapshots remain intact.
- [ ] Secure approval for the specific deployment and recovery plan. Record owner UAT after controlled deployment. Commercial production remains gated by physical reconciliation, authoritative availability and required UAT.
