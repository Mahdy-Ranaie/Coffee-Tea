# GIT-DECOMPOSE-001 — Independent delivery plan

[OPT-003](master-prompts/Prompt04-GitHub-workflow.md#opt-003--parallel-incremental-git-delivery) governed the original allocations. OPT-005 governs the remaining pre-release integration. Target `develop` with a dedicated PR and separate owner approvals. The verified December 21 snapshot and December 23 recovery record preserve the original allocation. The earlier 14-commit, 12-PR grouping is superseded.

PR #26 merged at `9b6dcf797e1debd70a5dcb053965ba7a17b5ee00`. The governance group includes [OPT-004](master-prompts/Prompt05-Codex-development-workflow.md#opt-004--minimum-functional-delivery). PR #27 merged the governance group. PR #28 merged Customer status. PR #29 merged role regrant. PR #30 merged account lifecycle. The table tracks delivery boundaries and leaves implementation evidence with each feature.

## OPT-005 release integration

The [owner-approved exception](master-prompts/Prompt04-GitHub-workflow.md#opt-005--consolidated-release-delivery) applies to v0.1.0-pre.1. PRs #26–31 integrated groups 01–05 and 07. [PR #31](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/31) merged at `86a67724c8e654b0a362006288e923573d439f94` after [Foundation CI](https://github.com/Mahdy-Ranaie/Coffee-Tea/actions/runs/52982738975) passed. This records the observed merge without inferring its authorization.

The remaining 32 approved groups (08–21 and 23–40) share one owner-executed commit and PR from `release/consolidated-pre-release` into `develop`. Groups 06 and 22 remain deferred. The table retains the historical allocations. Group 09 owns compact navigation. The local Group 14, 11 and 12 commits supply password, grid and confirmation changes. The approved deployment history retains 0027 → 0025/0026 and 0027 → 0028.

## Dependency order

The first 36 groups include 34 required and two deferred groups. The four approved release additions bring the total to 38 required groups. The original branch names below identify each scope boundary.

| Order | Feature or prerequisite                                       | Source branch                               | Delivery         |
| ----- | ------------------------------------------------------------- | ------------------------------------------- | ---------------- |
| 1     | Database development policy and artifact safeguards           | `feature/db-development-policy`             | Merged in PR #26 |
| 2     | OPT-003 parallel incremental Git delivery                     | `feature/opt-003-parallel-delivery`         | Merged in PR #27 |
| 3     | STATUS-004 Customer integer status                            | `fix/customer-integer-status`               | Merged in PR #28 |
| 4     | RBAC-BUG-001 role regrant                                     | `fix/rbac-role-regrant`                     | Merged in PR #29 |
| 5     | Account lifecycle guarded integration                         | `feature/account-lifecycle`                 | Merged in PR #30 |
| 6     | PROFILE-002 personal profile extension                        | `feature/profile-personal-fields`           | Deferred         |
| 7     | NAV-001 persisted role navigation                             | `feature/persisted-role-navigation`         | Merged in PR #31 |
| 8     | RBAC-BUG-002 protected role deactivation                      | `fix/protected-role-deactivation`           | Consolidated     |
| 9     | NAV-UI-001 compact navigation                                 | `feature/compact-role-navigation`           | Consolidated     |
| 10    | DB-QUERY-001 affected authorized query refinements            | `refactor/authorized-query-projections`     | Consolidated     |
| 11    | UI-GRID-001 shared grid refresh and controls                  | `fix/shared-grid-refresh`                   | Consolidated     |
| 12    | UI-MESSAGE-001 shared confirmation feedback                   | `fix/confirmation-feedback`                 | Consolidated     |
| 13    | ORDER-STOCK-001 confirmation shortage warnings                | `fix/order-confirmation-stock-warnings`     | Consolidated     |
| 14    | AUTH-PASSWORD-001 own-password change                         | `feature/own-password-change`               | Consolidated     |
| 15    | Shared catalog management infrastructure                      | `feature/catalog-management-infrastructure` | Consolidated     |
| 16    | CAT-UI-001 catalog management preview                         | `feature/catalog-management-preview`        | Consolidated     |
| 17    | UNIT-UI-001 Unit management preview                           | `feature/unit-management-preview`           | Consolidated     |
| 18    | PRICE-UI-001 Price management preview                         | `feature/price-management-preview`          | Consolidated     |
| 19    | SUPPLIER-UI-001 Supplier preview                              | `feature/supplier-management-preview`       | Consolidated     |
| 20    | INV-UI-001 Inventory preview                                  | `feature/inventory-management-preview`      | Consolidated     |
| 21    | CAT-READ-001 authorized SQL read integration                  | `feature/catalog-management-read`           | Consolidated     |
| 22    | MEDIA-ARCH-001 deferred media architecture registration       | `docs/media-architecture-registration`      | Deferred         |
| 23    | CATEGORY-API-001 guarded Category management                  | `feature/category-management`               | Consolidated     |
| 24    | UNIT-API-001 guarded Unit management                          | `feature/unit-management`                   | Consolidated     |
| 25    | PRODUCT-API-001 Product creation/metadata/publication         | `feature/product-management`                | Consolidated     |
| 26    | VARIANT-API-001 Variant metadata                              | `feature/variant-metadata`                  | Consolidated     |
| 27    | UNIT-COMPAT-001 read-only compatibility and owner maintenance | `feature/unit-compatibility`                | Consolidated     |
| 28    | VARIANT-CONVERSION-001 Variant creation and conversions       | `feature/variant-conversion-management`     | Consolidated     |
| 29    | PRICE-API-001 guarded Price management                        | `feature/price-management`                  | Consolidated     |
| 30    | SUPPLIER-API-001 guarded Supplier management                  | `feature/supplier-management`               | Consolidated     |
| 31    | INV-DESIGN-001 (INVENTORY-API-001 proposed design)            | `docs/inventory-api-design-review`          | Consolidated     |
| 32    | INV-READ-001 independent feature                              | `feature/inventory-read`                    | Consolidated     |
| 33    | INV-BATCH-001 independent feature                             | `feature/inventory-batch`                   | Consolidated     |
| 34    | INV-ADJUST-001 independent feature                            | `feature/inventory-adjustment`              | Consolidated     |
| 35    | PRODUCT-LIFECYCLE-001 independent feature                     | `feature/product-lifecycle`                 | Consolidated     |
| 36    | VARIANT-LIFECYCLE-001 independent feature                     | `feature/variant-lifecycle`                 | Consolidated     |
| 37    | UC-015 Customer master                                        | `feature/customer-master`                   | Consolidated     |
| 38    | UC-003 Published product detail                               | `feature/published-product-detail`          | Consolidated     |
| 39    | UC-021 Final PDF invoice                                      | `feature/final-pdf-invoice`                 | Consolidated     |
| 40    | UC-026 Customer order history                                 | `feature/customer-order-history`            | Consolidated     |

## Historical reconstruction rules

Use the preserved allocation to separate shared files by feature, including individual index records and tests. Retain the exact bytes of each pinned artifact with its owning feature. Validate both the working file and staged blob. Keep subsequent work in its own delivery group.

Inventory Read, Batch and Adjustment remain separate. Apply INV-SCOPE-SIMPLIFY-001 and retain the outstanding verification and reconciliation gates under OPT-004. INV-CLOSURE-001 provides shared evidence. Transfers and clearance remain deferred.

## GIT-DELIVERY-011 reconciliation

[PR #27](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/27) merged into develop at 3347ca68e9a190395d136c1da9dab7213a4dbd0d from feature/opt-003-parallel-delivery. The approved source 10f801478c42d35285c51ca9afacd23699ba9c3b and previous develop 9b6dcf797e1debd70a5dcb053965ba7a17b5ee00 are the merge parents. The merged tree matches the reviewed tree 469bc8677286e877a579bf059bab5c14fe86e91f exactly. All 14 files, 220 insertions, 14 deletions and Foundation quality checks match the accepted evidence.

GIT-DELIVERY-010 authorized PR creation only. The owner accepted the observed merge retrospectively under GIT-DELIVERY-011. The available approval record begins with PR creation.

The Customer status delivery uses the integrated baseline and the status-specific portion of C02. Drafts 0020 and 0021 are historical. The already applied 0022 is included for traceability. The separate role regrant and query refinements retain their independent delivery gates.

## GIT-DELIVERY-019 preparation

The owner authorized isolated preparation of Delivery 04 on fix/rbac-role-regrant from develop at 07a56463aaecf1fa0300bafdf393530d2d991b0d. [PR #28](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/28) includes Customer status 0022 and the corrective profile test. The role regrant procedure uses that status contract and retains the restricted runtime and guarded executor from PR #26. PR #27 governs the independent delivery.

Delivery 04 includes the historical 0019 draft, applied 0023 procedure, existing regrant tests and related records. The existing GWP-021 adapter already binds the current occurrence for revocation. No application change or migration replay is required. Commit, push, PR and merge each require separate approval.

## GIT-DELIVERY-024 preparation

[PR #29](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/29) merged at 991442d73f094b4d38139b53ed112cb57cd62ef6. Delivery 05 uses the existing account, authorization and guarded execution paths on that baseline. It carries the historical 0024 draft, the applied 0027 replacement, the shared deployment record and the existing batch-boundary test. The approved sequence was 0027 → 0025 → 0026. The navigation payload and SQL remain in Delivery 07. No migration replay is required.

Keep the restricted runtime, typed Customer status and role regrant contracts from Deliveries 01–04. Assisted activation remains closed. Commit and later delivery operations require separate authorization.

## GIT-DELIVERY-028 — Delivery 05 closure

GIT-DELIVERY-025 authorized the local commit, GIT-DELIVERY-026 the push and GIT-DELIVERY-027 the creation of [PR #30](https://github.com/Mahdy-Ranaie/Coffee-Tea/pull/30). GitHub records the merge on December 31, 2026 at 10:50:03 UTC. GIT-DELIVERY-028 records the verified merge retrospectively. The available approvals establish PR creation authority. A prior merge authorization is unverified.

[Foundation CI 52950584753](https://github.com/Mahdy-Ranaie/Coffee-Tea/actions/runs/52950584753) passed. Source `82cce8cb9f65bc2e281254e8640cd54054d8f571` and merge `29217f26d116a7e8dccb5f98e2e09ef7cae44940` share tree `d62116134280924e1fd2301415ea29595d9f584e`. The functional and Inventory freezes remain active. The 447 original changes and consolidated index retained their fingerprints.
