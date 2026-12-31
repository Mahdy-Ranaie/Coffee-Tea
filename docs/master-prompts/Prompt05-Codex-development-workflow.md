# Prompt05 — Codex development workflow

Product Flow | Specification v0.0.37 | 2026-12-31 | OPT-005 consolidated pre-release delivery

## 1. Agent contract

Read AGENTS.md and use `PROJECT-INDEX.json` as the primary navigation and status reference before edits. Identify the relevant service, module or use case and retrieve the applicable requirements and supporting documentation. Approved master prompts remain canonical for business requirements.

Apply the latest approved lifecycle, architecture, security, documentation, source identification and verification requirements and the clean-code standard as first-party code is written or changed. This applies to application code, tests, scripts, validators, report generators and development tooling. Before declaring completion, review the affected code, correct scoped violations, maintain comments, tracking tags and applicable fake-data markers, and run the required quality and regression checks. Update affected index entries with actual evidence. Leave verification incomplete and record the blocker when a required check fails or cannot run.

Apply STRING-NORM-001 to affected business-input paths during every implementation and refactoring activity. Section 3 defines the application boundary and the required checks.

### STATUS-004 — Mandatory typed integer status policy

Apply this project-independent policy to every approved integer status domain. Use a distinct immutable EnumClass with stable IDs, codes, centralized descriptions and typed localization keys. Prevent assignment across status domains. Reject unknown identifiers at boundaries. Replace application magic numbers with named definitions. Derive compatible API codes, flags and labels from a single authoritative persisted status.

Under DB-QUERY-001, map collection filters to typed status IDs before executing SQL. Preserve authorization, lifecycle rules, ordering, counts and pagination. Verify ID mappings, constraints and any legacy backfill offline before a separately approved deployment. Preserve frozen migrations, history and snapshots.

Product Flow Customer retains the approved integer design. User lifecycle retains the authoritative `users.status NVARCHAR(24)` and the typed codes ACTIVE, INACTIVE and PENDING_ACTIVATION. Bind validated User status codes directly in SQL collection filters.

### DB-QUERY-001 — Mandatory database query policy

Apply DB-QUERY-001 across projects and persistence technologies when designing, reviewing, implementing or refactoring database-backed paths. Trace the affected request through authorization, repositories and the database. Bound query work to the requested scope and preserve authorization, ownership, transaction consistency, audit and data integrity. Prioritize improvements by measured cost or a source-confirmed execution pattern. Existing access and execution approvals still apply.

The mandatory collection-fetch scope covers all entity repositories that return collections using custom query parameters. Review all applicable collection-fetch methods and refactor only confirmed violations. The mandatory refactor excludes single-record retrieval, including `GetById` and `GetByCode`. Existing security and correctness requirements still apply to those methods.

Prioritize services under implementation, refactoring, testing or review. Read finalized service contracts when dependencies require them. Retrieve complete finalized implementations when necessary to investigate behavior, verify compatibility or make an approved change. Treat finalized status as a work status and evaluate defects on their evidence. Preserve contract compatibility and reopen finalized work when approved requirements affect it. Avoid repeatedly analyzing unrelated files.

Keep index entries concise. Reuse stable service identifiers across refactors and keep repository-relative source paths accurate. Track implementation, persistence, documentation and clean-code verification independently. Update affected tracking during development and reconcile accumulated changes during consolidated pre-commit preparation.

Reuse confirmed answers; ask about material business, security or architectural ambiguity, decide minor implementation details independently and disclose them. Work in small testable increments under the lifecycle in section 10 and the clean-code standard in section 9. Never claim tests, commit, push or deployment without actual evidence.

## 2. Layering and security

`src/app`, `src/components` and `src/features` handle Next.js presentation. `src/domain` owns persistence-independent entities and invariants. `src/application` owns interface-based services, DTOs, validation, workflows and transaction boundaries. `src/infrastructure` implements persistence, authentication and other external adapters. `src/server` provides trusted actions, authorization, configuration and composition. Shared framework-independent types and helpers live in `src/types` and `src/lib`.

Apply SOLID with focused responsibilities, compatible substitutes, narrow contracts, adapter extension and dependency inversion. Use readable names, shared schemas, composition and small functions. Domain and application code depend on inward-facing abstractions. Construct dependencies with TypeScript factories in `src/server/composition` and use constructor injection in services. REST handlers, Server Components and Server Actions resolve services there. Use shared scope for immutable infrastructure, request scope for contextual services and transaction scope for repositories that share a transaction client. Client bundles receive browser-safe DTOs, schemas and Server Action references.

Trusted handlers select stable action codes and validate verified session identity, account status, current grants, resource ownership, allocations and sensitive fields. The protected source registry maps actions to database permissions. Super Admin bypasses RBAC only. Keep client-provided permissions, costs and totals outside trusted decisions. Protect RS256 signing keys and credentials. Never log secrets, OTPs, tokens or unnecessary personal data. Preserve integrity with transaction boundaries, concurrency and idempotency safeguards, constraints and audit.

Resolve local browser identities through the regular credential and session services in server-only composition. Require loopback, development mode and both DEV_AUTH_ENABLED=true and DEV_CREDENTIAL_AUTH_ENABLED=true. Revalidate current account, role and ownership at protected reads and writes. Keep the generated plaintext JSON inventory private and exclude it from Git, client bundles, routes and deployments.

## 3. Forms and rendering standards

One reusable ConfirmDialog for all create/update/delete mutations and consequential state changes, including soft delete; confirm with accessible modal before POST/PATCH/DELETE/Server Action, cancel without side effects, disable duplicate submission, keep form values on failure. Use appropriate reusable modal components. Validate required fields, type, format, min/max length, numeric ranges, precision and business constraints in Zod on server and client where appropriate. Explicit DB field lengths and schema-compatible limits; server enforces authorization, uniqueness and constraints independently. Return consistent typed success/error responses and localized field errors. Do not reload the entire page after mutation; targeted query invalidation/cache updates and selective route revalidation. Isolate component state, avoid unnecessary parent/child renders, use stable keys and props, memoize only when profiling supports it. Use route chunking and dynamic import for expensive optional components; use image variants, server pagination and bounded requests.

### STRING-NORM-001 — Mandatory implementation and refactoring rule

At the application boundary, normalize applicable text with the shared Unicode lowercase and trim function, then run field and business validation before passing typed values to repositories. This applies to forms, REST, Server Actions, direct service calls, create, update, and import intake. Preserve the field's own required, optional, length, format and blank-value rules. Use actionable, localized correction guidance (BUG-003).

Apply the same normalization to search, free-text filters and comparable uniqueness keys. Reuse the shared helper and verify normalized values at the repository boundary. Preserve the approved exact-value exceptions, Persian and Arabic spelling, and trusted snapshots. Keep search-only folding within bilingual title search. Validate pinned imports for canonical new values without rewriting the approved source or its original business values.

Record focused regression evidence and numbered manual acceptance under the existing UAT-CHECKLIST-001 gate. Cover the affected entry points, normalization before validation, field guidance, and applicable exceptions. [Approved policy and field exceptions](../architecture/STRING-NORM-001.md#input-and-persistence-contract)

Apply UI-VAL-D01 and BUG-003 globally using the shared validation schemas, field-error codes, red error styling and existing confirmation components. Show actionable localized messages on both client and server failures, associate the message with the field, and move focus to the error summary or first invalid field as appropriate. Keep credentials and proofs out of feedback. Verify validation with keyboard, screen reader and RTL/LTR flows using the existing UAT checklist.

Apply UI-FORM-001 in all new and changed business forms using the permanent-label, 40px and 44px sizing, 8px radius, responsive spacing and accessible feedback rules in Prompt02. Adopt existing forms incrementally, starting with ACC-EXT. Preserve server-first rendering, existing validation, authorization and confirmation. Prefer CSS-only visual behavior. Minimize client JavaScript and unnecessary rerendering, and use existing shared components and dependencies. Keep selector search and pagination server-side. Verify affected rendering performance and bundle impact with focused evidence, and track manual acceptance separately. Apply UI-BUTTON-001, UI-GRID-001 and BUG-003 at their shared boundaries.

## 4. Verification and delivery

For DB-QUERY-001, reuse completed optimizations and valid evidence under OPT-001 and OPT-002. Verify affected query signatures and statement counts, sequential dependencies, relationship loading, projections, row-dependent fan-out and repeated authorization reads. For changed collection methods, check that authorization, filtering, ordering, pagination and counts use the same intended scope. Identify the measured path and conditions and distinguish measured results from source findings. Use focused read-only diagnostics when authorized and omit parameter values, credentials and personal data from evidence. Remove temporary diagnostics after use.

OPT-002 Adaptive Thinking Selection uses the existing OPT-001 complexity levels. Select the least reasoning effort sufficient for the task's uncertainty, impact and verification needs when the runtime exposes that setting. For L1 and routine L2 work, use focused reasoning and direct checks. For L3 work, compare material alternatives and test the affected workflow. For L4 and L5 work, use deeper reasoning for cross-layer changes, security, irreversible decisions and release gates. Reassess the level when risks or evidence change. Reuse verified evidence and record material changes in effort and their reasons in the existing development report. Follow explicit owner or runtime settings where applicable, and report unavailable telemetry as unavailable.

SYNC-001 applies to ADR-01 through ADR-26 and every future approved database design change. Record cross-layer impact in the existing `PROJECT-INDEX.json` database synchronization section using stable approval or requirement IDs and existing technical entries. Assess database entities, domain models, repositories, application services, DTOs, APIs, validation, forms, grids, selectors, navigation, permissions, localization and tests. Mark inapplicable layers explicitly. Use existing contracts and test evidence by reference.

For ADR-25, verify that each generated SQL entry point requires the confirmed development instance and an approved SQL Server 2022 edition. Reconcile generator output and the exact DB-EXEC-001 checksums offline. Compare the migration against the inspected Git baseline to verify that its schema and seed payload stayed intact. Record runtime acceptance separately after execution approval.

For ADR-26, verify the frozen initial migration and separate additive package, individually granted guarded procedures, one transaction client and shared lock order. Exercise authenticated binding, deterministic keyed digests, expired requests, safe reconciliation, and explicit commit or rollback outcomes within the existing QA-002 scenarios. Track physical design approval, implementation and live verification independently. [ADR-26 guarded writes](../database/ADR-26-GUARDED-WRITES.md)

Keep the ADR-26 and generated DB-ACCESS-001 owner transport checks aligned. Verify that local Shared Memory and encrypted TCP satisfy the transport predicate, and that unencrypted TCP and Named Pipes fail. Keep original-login, authorization and target validation independent of transport. Verify remote owner and application TCP certificate validation in the client. [Connection policy](../database/ssms/guarded/README.md#connection-policy)

Track implementation and verification independently for each layer. Record deferred work with the decision reference and next action. Reopen evidence when a contract changes and distinguish existing synthetic verification from SQL Server verification. A database change is complete only when every applicable layer is implemented and verified, including application behavior and UI. Report layer progress and deferred work through OPT-001 using the project inventory as the source. Keep physical schema, database execution and GitHub delivery approvals separate.

Track Server Actions, action controls and owner acceptance explicitly. For each deferred requirement, record a stable ID, affected layers, future milestone, implementation dependencies and independent implementation and verification statuses. Record owner acceptance only from explicit owner evidence. A proposed test or passing design review does not satisfy application acceptance.

Use the [OPT-001 incremental workflow](../OPT-001-INCREMENTAL-TESTING.md) and [approval index](../APPROVAL-INDEX.json). Classify scope from L1 to L5. Reference persistent approvals, state only new changes and retrieve the minimum sufficient context. Link each execution to its prior record and report changed work, actual evidence, blockers and the next focused action. Record measured input, output and cached tokens and actual cost when available. Preserve security, traceability and separate delivery approvals.

DATABASE-CLOSURE-001 freezes work to approved scope. Resolve demonstrated security, integrity and functional blockers. Defer nonessential improvements until database closure. New business features, requirement expansions and unnecessary abstractions or development packages are outside scope. Review changed files and affected dependencies, reuse valid evidence and reopen only affected checks. Run required applicable milestone and delivery checks. Apply this scope discipline to future milestones unless the owner explicitly approves a change.

DATA-SYNC-001 is a mandatory formal database closure gate. Verify DS-01 through DS-15 against the primary SQL Server database and existing implemented workflows. Record missing records, conflicts and archive disposition before separately approved imports. Isolate fixture composition to test harnesses and require a new verified final backup after persistent data changes. Preserve prior execution evidence and the QA-002 scenario inventory. [DATA-SYNC-001 requirements](../database/DATA-SYNC-001.md)

Defer all in-memory database implementation, enhancement, optimization and dedicated maintenance to the Improvement Session. Keep the original task IDs, owning technical entries and verification history. Active persistence work targets SQL Server relational repositories, Prisma integration and approved guarded procedures. Keep temporary adapters until their replacements are verified. After relational cutover, report persistence failures through the existing error contract and prohibit silent fallback to in-memory or JSON business persistence. Retain test fixtures, test doubles and ordinary temporary computation. Preserve SQL Server security, integrity and acceptance gates. [Improvement Session inventory](../database/IMPROVEMENT-SESSION.md)

The isolated DB-R05 discovery warning remains historical. Keep actual cross-database isolation, least privilege, authentication, certificate-validated application TCP and integrity checks mandatory. Complete production account hardening and enforce explicit discovery denial before production deployment.

Use the [database closure record](../database/DATABASE-CLOSURE-001.md) for DB-R01 through DB-R08. Continue through related tasks within each authorized milestone and consolidate documentation and DOCX synchronization at DB-R03. Stop at required approval gates or when security, integrity, unavailable dependencies or irreversible operations prevent further work. Track implementation, verification and delivery separately and report actual results at milestone boundaries.

### DB-SIMPLIFY-002 — Sole development database policy

Owner approved on December 18, 2026 as a permanent global development policy. ProductFlow_Dev is the sole development database for migration preflight, execution, reconciliation, integrity checks, application development and explicitly authorized functional verification. Use its established restricted application login, server-only connection string and shared Prisma pool. Use synthetic fixtures for offline checks. Eliminate mandatory creation of backup-verification, rehearsal, isolated and temporary databases. DB-SIMPLIFY-002 supersedes conflicting development requirements in DB-SIMPLIFY-001, earlier recovery procedures, checklists and delivery gates. Preserve their historical records, backups and pinned artifacts. Existing backup files and databases may be preserved as evidence; their deletion or destructive restoration requires separate owner approval.

Keep certificate-validated TCP, approved direct-owner checks, least privilege, cross-database security isolation, guarded procedures, RBAC, audit, data integrity and transaction invariants. Require a separately approved target-bound executable and verified checksums before database execution. For persistent changes requiring recovery, quiesce affected writers, establish a fresh checksummed backup file, verify it with RESTORE VERIFYONLY WITH CHECKSUM and record its backup history. Inspect the live target and capture redacted baseline counts, checksums, object definitions, grants and invariants as applicable. Execute the reviewed package in its authorized transaction boundary, stop on a failed prerequisite and roll back open transactions when appropriate. Reconcile committed state or ambiguous outcomes before retry. Perform applicable post-deployment integrity, data, registry, permission and functional verification directly on ProductFlow_Dev, then verify the required final backup file before reopening writes. Record the limitations of file verification accurately. Destructive restoration, credential and permission changes, additional artifact authorization and production release remain separately gated. Preserve exact approved artifact bytes; if an older executable requires a retired database, prepare a compatible successor and obtain exact execution approval. Continue independent application work when a gate blocks deployment. Apply OPT-001 and OPT-002 to reuse valid evidence and run essential affected checks. [ADR-26](../database/ADR-26-GUARDED-WRITES.md)

Require meaningful TSDoc or JSDoc summaries using `/** ... */` for interfaces and their methods, entities, enums, DTOs, services, repositories, Unit of Work contracts and implementations, and important utility and business logic. Use parameter, return, exception, remarks, example, cross-reference and type-parameter tags where they clarify the actual contract. Document constraints, authorization, transaction scope, retries, rollback and other relevant effects. Update comments as behavior changes and use `@inheritDoc` for complete shared contracts. Pay particular attention to pricing and discounts, FIFO, ownership, role checks, transitions, JSON persistence, hierarchy rules and authentication. Run documentation linting and `npm run docs:code:check` as quality gates.

Use Vitest for unit and integration tests and Playwright for browser tests. Test Zod limits, confirmation, cancellation, failure recovery, mutation without a full-page reload, responsive RTL/LTR, themes and keyboard interactions. Add tests for role changes, object ownership, login, FIFO and other business rules as those modules are introduced.

Run focused tests during ordinary development and comprehensive applicable regression at milestone and consolidated delivery gates. QA-001 defines approved scenarios and centralized tracking in `docs/TEST-INDEX.json`. Generate `docs/TEST-STATUS.md` from actual results. Code coverage measurement is optional and informational. When measured, include applicable first-party executable source and report global, per-module and security-critical coverage. Add tests for meaningful behavior, including domain, authentication, authorization and ownership, and avoid repeated test generation solely to increase percentages. Require passing evidence for 100% of applicable security acceptance criteria and traceable verification for 100% of implemented technical entries.

Record implementation, persistence and verification independently. Invalidate affected verification evidence after relevant changes. Correct scoped defects, add regression assertions where needed and record actual retest results. Track production-dependent and manual owner verification separately. Block the milestone gate when mandatory local evidence is missing or its checks fail.

For each applicable implementation milestone, add a numbered manual acceptance checklist to its existing specification or verification record. Assign a stable milestone-scoped ID to each item and state an observable expected result. Record each item as `NOT RUN`, `PASS`, `FAIL`, `BLOCKED` or `NOT APPLICABLE`, with a brief reason for any blocked or inapplicable item. Keep manual observations separate from automated evidence. Reuse unchanged passing items, correct failures and retest only affected functionality. Mark the milestone accepted only after all mandatory applicable items pass and the owner explicitly confirms acceptance. Keep the checklist focused on acceptance criteria and retain IDs and outcomes in the existing records.

For the remaining v0.1.0-pre.1 integration, apply [OPT-005](Prompt04-GitHub-workflow.md#opt-005--consolidated-release-delivery) instead of the individual PR rule. Outside this exception, follow [OPT-003 — Parallel Incremental Git Delivery](Prompt04-GitHub-workflow.md#opt-003--parallel-incremental-git-delivery). **ONE FEATURE — ONE PULL REQUEST.** Each independently defined feature or functional implementation milestone has its own feature branch, one or more coherent atomic commits, and a dedicated PR targeting develop. Include the feature implementation, tests, migration artifacts, synchronized documentation and applicable verification together. Record independent owner approval and merge tracking for each PR. Shared infrastructure may have a dedicated prerequisite PR. Sequence dependent features through develop and continue active functional development in parallel. Preserve immutable migration artifacts and every separate execution, commit, push, PR creation and merge approval gate. Keep functional development active under its business and execution approvals while isolated delivery reconstruction continues independently. Coordinate shared database modifications, preserve snapshot boundaries, and record later changes in separate incremental delivery groups. Reuse evidence and minimize repeated delivery analysis.

Master prompt synchronization is a mandatory pre-commit quality gate for every branch. During active development, record approved requirement changes when applicable and keep source documentation, tracking and TODO: Fake Data markers current. Consolidate broader documentation synchronization and DOCX regeneration at the gate. Source-code changes alone do not require master prompt edits or version increments.

Before requesting owner approval to commit and push, complete one consolidated review of all changes since the previous commit.

1. Review the Git diff against the latest approved requirements. Verify clean-code compliance, source documentation, tracking tags, project-index references and TODO: Fake Data markers.
2. Review `PROJECT-INDEX.json`, all five canonical Markdown master prompts it lists, AGENTS.md, README.md, CHANGELOG.md, `docs/FAKE-DATA-TRACKING.md`, and relevant architecture and use-case documents and migration drafts. Synchronize affected index entries, paths and statuses with affected documentation, refresh the consolidated status report under section 14, and record the accumulated changes in CHANGELOG.md. Distinguish approved requirements, implemented functionality, pending functionality and proposed architecture. Avoid duplicating requirements or adding unapproved business rules.
3. Regenerate the DOCX copies with `node scripts/generate-master-prompts.cjs`. Verify with `node scripts/generate-master-prompts.cjs --check` and `npm run docs:check`.
4. Run the applicable quality gates, including `npm ci`, formatting, documentation checks, lint, type checking, unit and integration tests, browser tests and the production build. Verify that credentials, secrets, real customer data and runtime files are excluded from the proposed commit.
5. Prepare a consolidated implementation report with actual check results, limitations and a proposed Conventional Commit message. Request explicit owner approval before committing or pushing. Commit implementation and synchronized documentation together after approval. Follow Prompt04 for remote changes and obtain separate owner approval before merging a pull request.

Review of a migration draft leaves SQL Server access and migration execution subject to explicit owner approval.

### OPT-004 ? Minimum functional delivery

Owner approved December 27, 2026. Apply OPT-004 with OPT-001, OPT-002 and OPT-003 to REL-FUNCTIONAL-001 and REL-INTEGRATION-001. Inspect existing functionality first. Deliver only missing approved list, detail, create and update operations and essential business services. Require explicit scope for removal, archive or restore. Reuse existing architecture, validation, authorization, transactions, audit and receipts. Preserve historical data. Avoid duplicate services, speculative infrastructure and repeated checks. Test the affected paths and retain valid evidence.

Functional development takes priority. Continue technical verification and independent feature delivery in parallel. Freeze Inventory development at audits 382?384. Retain the restricted-runtime gate, actual SQL concurrency and rollback, operation receipts, live API and browser checks, physical reconciliation, operational readiness and owner UAT. Keep unknown balances unreconciled and public availability cutover gated.

Record actual results and blockers incrementally. Consolidate documentation and DOCX synchronization at pre-commit. Preserve every security, migration and Git approval gate.

## 5. Approved milestone roadmap

01 Foundation provides Next.js, strict TypeScript, the minimal localized landing and layouts, reusable confirmation, a synthetic server-side grid, Docker and CI configuration. 02 Initial UI refines navigation, accessibility and separate area shells. 03 Authentication/RBAC covers password, OTP, JWT and permission design. 04 Products/media covers categories, units, variants, pricing and optimized media. 05 Purchases/inventory covers suppliers, batches, FIFO, movements and allocations. 06 Customers covers profiles, classification, debt and pricing. 07 Orders covers draft, acceptance, PDF/link preview, final offers, completion and returns. 08 Club covers membership, loyalty and rewards. 09 Reports/dashboard covers metrics and exports. 10 Hardening covers performance, accessibility, security, tests and deployment readiness. The database execution freeze applies to each milestone until explicit approval per Prompt01.

The refactored foundation adds typed repository ports, in-memory adapters, Unit of Work, explicit composition and an isolated RS256 implementation. Milestone 03 owns production authentication endpoints and session persistence.

Schedule DASHBOARD-001 with NAV-001. Reuse the approved role-menu assignment path where supported, apply RBAC-002 delegation rules, and verify the existing staff report items under UC-031 before expanding the inventory. Preserve the existing database approval boundaries. [DASHBOARD-001](../use-cases/UC-031-dashboard-items.md)

Under NAV-TYPE-D01, resolve Role–Menu presentation through the existing protected MenuType relationships and approved source bindings. Apply compatible-role union, revocation and deduplication before rendering. Keep action, report and ownership checks independently enforced. [NAV-001 role-menu matrix](../database/ROLE-MENU-MATRIX.md)

NAV-UI-001 applies to current and future menu groups. Use the shared compact horizontal navigation renderer with default-collapsed dropdowns outside document flow, current-page and parent-group states, keyboard and outside-click dismissal, and responsive RTL/LTR placement. Suppress exact duplicate secondary links already present in primary navigation while preserving routes available only in the local workflow. Use server-authorized navigation items and keep independent route, action and report authorization. [NAV-UI-001](../database/ROLE-MENU-MATRIX.md#nav-ui-001-compact-navigation)

## 6. ServerDataGrid contract

Use one typed client component for application tables. Requests contain `page`, `pageSize`, `search`, `filters`, `sortBy` and `sortOrder`. The response contains `items`, `total`, `page`, `pageSize` and `totalPages`. REST query filters use `filter.<field>` and only declared fields and values are accepted. Default size choices are 10, 25, 50 and 100. Validate bounds and reject unsupported or repeated values.

The server normalizes applicable search and free-text filter values under STRING-NORM-001, validates input, enforces authorization when available, applies search, applies all filters, counts filtered records, sorts with a stable secondary key, and paginates in that order. Requests beyond the final page return an empty items array and the actual filtered count. Zero results yield zero totalPages. Production data stays in the repository and only the requested page goes to the browser. Obsolete client fetches can be canceled and relevant queries are refreshed after a successful mutation.

Apply DB-QUERY-001 to each grid request. Apply the authorized search and filter conditions before counting or paging. Project only the fields needed by the view, bound related reads to the selected page, and preserve the matching count, stable order and access predicates. Include automatic refetch and mutation invalidation when reviewing query frequency. Preserve cancellation and grid context.

The synthetic example exposes `GET /api/v1/demo/items`. Successful results use `{ ok: true, data }` and errors use `{ ok: false, error: { code, fields? } }`. Use stable validation codes for localizable form errors and keep unexpected error details off the wire.

Apply UI-GRID-001 during every affected implementation and refactor. Use the shared ServerDataGrid three-dot row action menu with localized names and only the authorized actions applicable to the row. Preserve server authorization, confirmation, focus restoration and grid query state. In Roles, project the independent Persian and English title cells from the existing authorized read data without changing sort or fallback contracts. Verify affected behavior and record manual checks under UAT-CHECKLIST-001. Apply STRING-NORM-001 and BUG-003 at existing form and service boundaries. [UI-GRID-001](../architecture/UI-GRID-001.md)

Apply UI-BUTTON-001 to all existing and future business actions. Assign the shared semantic variant by action intent and reuse it for Button, three-dot menu entries and confirmation where applicable. Use the Prompt02 palette and shared theme tokens. Preserve authorization and confirmation requirements. Check labels, icon and border inheritance, contrast, keyboard focus, disabled and pending states, RTL/LTR, and BUG-003 error feedback. Record focused automated evidence and separate numbered manual results under UAT-CHECKLIST-001. [UI-BUTTON-001](../architecture/UI-GRID-001.md#ui-button-001-semantic-action-colors)

## 7. Repositories and Unit of Work

Define segregated generic read and write contracts with distinct entity, ID, create, update and query types. Reuse the grid contract for repository lists. Use specialized ports for lookups, FIFO, ownership and business workflows. Keep Prisma query objects inside infrastructure. Expose soft deletion only where the entity supports it. Preserve completed business records and history.

Apply DB-QUERY-001 to repository and transaction execution. Prefer explicit field projections and batched relationship loading. Check actual statements because one ORM call can emit several reads. Identify repeated reads, per-record queries and sequential dependencies before changing them. Reuse authorization results only within a boundary where they remain current and equivalent. Preserve independent authorization at protected entry points and revalidate within transactions when required by the existing contract.

Across all entity repositories, compose complete authorized predicates, search, filters, field projections, sorting, pagination and associated counts in the database before executing parameterized collection reads. Return only matching rows and required attributes. Prevent unnecessary full-table retrieval followed by application filtering. Preserve existing query contracts and valid optimizations.

Use a transaction callback that supplies all participating repositories. The reference in-memory implementation stages changes against a shared snapshot, publishes once on success and discards changes on operation failure. It rejects overlapping or nested calls on the same instance. Cover substitution, atomic publication, rollback and error propagation in tests. Future Prisma adapters share one interactive transaction client, with isolation and concurrency controls selected for each workflow. SQL Server transaction behavior requires separate verification after database approval.

## 8. Mandatory fake data tracking

Use the exact text `TODO: Fake Data - Replace with SQL Server persistence using Prisma.` in the appropriate comment syntax wherever code creates, generates, reads or manages temporary fake business data. Mark hardcoded records and development identities, mock authentication, fixture loaders, JSON and in-memory repositories, temporary Unit of Work implementations, simulated services, synthetic API responses, dashboard statistics, report calculations, inventory, orders, invoices and dependency injection registrations for temporary providers.

Also mark temporary authentication implementations with the exact text `TODO: Fake Data - Replace with real authentication and SQL Server.`

Keep standard JSON fixtures free of comments. Register the fixture file paths and mark their loaders and repositories. For each temporary implementation, record the module, source paths, JSON data path, purpose, current implementation, planned SQL Server replacement, repository interface, named migration draft and status in `docs/FAKE-DATA-TRACKING.md`. Supported statuses are `FAKE`, `READY_FOR_MIGRATION`, `MIGRATED`, `VERIFIED` and `REMOVED`. Apply the rule to existing implementations and future changes.

During final database integration, search the full project for `TODO: Fake Data` and reconcile the results with the inventory. Replace temporary persistence providers with Prisma repositories and preserve service and dependency injection contracts. Verify business workflows against SQL Server before removing temporary runtime code and its markers. Retain isolated test fixtures where needed. Migration execution requires explicit owner approval.

The local order implementation keeps seed JSON read-only and publishes new mutable JSON generations through `JsonUnitOfWork`. Each generation is staged fully before publication, and concurrent conflicts are retried against the latest snapshot. Keep writes behind the application interfaces and run validation and authorization on the server. Sign in with separate synthetic Admin and Seller credentials to verify management and ownership boundaries.

For missing product images follow AGENTS.md and keep docs/MEDIA-FILES.md current. Test that placeholders and hidden images preserve catalog and order functionality.

## 9. Mandatory project-wide clean-code standard

Apply this standard to all new and modified first-party code across the project. Its version is `0.0.2`, the Prompt05 version that introduced these rules. Advance the standard version when the rules themselves change. Keep the existing business rules, public contracts, security boundaries, dependency direction and user-visible behavior unless the owner approves a separate change.

- Apply Single Responsibility and the other SOLID principles. Keep functions and components focused, separate business decisions from presentation and delivery, and follow section 2 for dependency injection. Keep closely related code together. Split modules when the responsibility or contract warrants it.
- Choose names that explain what a value represents or what an operation does. Prefer clear arrow functions where suitable. Use guard clauses for invalid or exceptional cases when they clarify the main path. Remove unnecessary branching, duplicated decisions and dependencies. Reuse existing helpers and abstractions where they express the same behavior.
- Keep strict TypeScript and reuse shared contracts at boundaries. Document intent, constraints and side effects with meaningful TSDoc or JSDoc as specified in section 4. Maintain fake-data markers under section 8.
- Refactor in small, reviewable module-level changes. Run regression checks against the normal entry points, and report actual results, decisions, remaining work and blockers under section 4.

## 10. Development lifecycle and affected files

1. Read AGENTS.md and `PROJECT-INDEX.json`. Identify affected workflows through `docs/USE-CASE-INDEX.json` and use both indexes to locate applicable approved prompt sections and supporting documents.
2. Determine the affected files, modules, services, classes, components, methods and direct dependencies. Retrieve the relevant contracts and implementations. Read finalized dependency contracts as needed and retrieve complete finalized implementations when investigation, compatibility or the requested change requires them.
3. Search the affected source scope for `@refactor` and `@techDebt`. Evaluate their relevance to the current task. Keep unrelated debt and verified implementations outside that scope.
4. Implement the request under section 9. Apply STRING-NORM-001 to affected input paths under section 3 and DB-QUERY-001 to affected database paths under sections 4, 6 and 7. Review parameterized collection fetches for confirmed violations and preserve completed optimizations. Apply the single-record exclusion in section 1. Review modified code, reuse existing implementations and refactor existing code or directly affected dependencies where the evidence justifies it.
5. Maintain source documentation, tracking tags, affected business and technical index entries and mandatory fake-data markers. Review and update related tests, then run applicable quality and regression checks. Record actual results, update verification status and continue to the next task.

| File or area                              | Action                                                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| AGENTS.md and `PROJECT-INDEX.json`        | Read before development. Update affected tracking entries.                                    |
| Canonical master prompts                  | Read applicable sections and record approved requirement changes. Preserve unrelated prompts. |
| Source files and direct dependencies      | Review the affected scope and change or refactor where justified. Preserve unrelated files.   |
| Source documentation and related tests    | Maintain comments and tags during implementation. Review, update and run relevant tests.      |
| `docs/FAKE-DATA-TRACKING.md`              | Update when temporary implementations are affected.                                           |
| Architecture guides and README.md         | Update affected architectural decisions and applicable user or developer instructions.        |
| CHANGELOG.md and master prompt DOCX files | Synchronize during the consolidated pre-commit gate in section 4.                             |
| Migration drafts and database             | Update drafts when required and preserve the database execution freeze.                       |

Reopen finalized work when new requirements, defects, vulnerabilities, architecture or dependency changes, incompatible contracts, regression failures or approved technical debt justify it. Review and refactor within the affected scope for routine requests.

## 11. Initial clean-code baseline

Establish a one-time baseline across the entire first-party codebase, including finalized implementations. Check previous reviews, refactors and verification evidence and continue the unfinished or unverified work. Preserve behavior and review or refactor incrementally under section 9. Run applicable checks and regressions, and record the reviewed modules, evidence and limitations in the index. Subsequent comprehensive reviews or refactors require explicit owner request or approval. Routine development uses section 10.

## 12. Source identification and verification tracking

Use documentation comments on important services, repositories, classes, components, methods or workflows. Use stable identifiers already in the index and choose one declaration for each tracked identity. Keep trivial functions and private helpers free of incidental tags. Mutable verification status belongs in the index.

| Tag           | Use                                                                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `@module`     | Stable functional module name in the leading file-level documentation comment.                                                         |
| `@serviceId`  | Existing `PROJECT-INDEX.json` identifier on the representative declaration for the tracked service or module.                          |
| `@refactor`   | Unique identifier for a specific outstanding refactoring requirement, listed under the owning entry.                                   |
| `@techDebt`   | Concrete description of a known limitation. Pair it with the refactoring identifier when the limitation calls for tracked refactoring. |
| `@see`        | Reference to a related contract or implementation.                                                                                     |
| `@deprecated` | Implementation scheduled for replacement. Document the replacement when known.                                                         |

For example, a catalog service can declare `@module catalog` in its file header and `@serviceId uc-004-product-catalog` on the service. Use `@refactor REF-001` on the method that owns an outstanding requirement, with `@techDebt` describing the limitation. Continue using the exact fake-data markers and removal conditions in section 8.

Extend existing index entries with `module` and a `cleanCode` object containing `status`, `standardVersion` and `openRefactors`. Use the existing `id`, `title`, `sourcePaths`, `contracts`, `dependencies` and `tests` to locate and verify tracked implementations. Use repository-relative paths and group cohesive files by directory where appropriate. Record shared initial review evidence under `cleanCodeBaseline` and record specific verification limitations in `cleanCode.limitations`. Track at a meaningful service or module level. Keep ESLint, TSDoc, TypeDoc and the project-index check compatible with the conventions. Run `npm run docs:code:check` to validate the index and source references together with the code documentation.

| Clean-code status | Meaning                                                                |
| ----------------- | ---------------------------------------------------------------------- |
| `UNREVIEWED`      | Existing implementation awaits review.                                 |
| `IN_PROGRESS`     | Review or refactoring is underway.                                     |
| `NEEDS_REVIEW`    | Changes or outstanding verification require review.                    |
| `NEEDS_REFACTOR`  | A specific refactoring requirement exists.                             |
| `VERIFIED`        | Review and applicable verification passed under the recorded standard. |

During the baseline, move from `UNREVIEWED` through `IN_PROGRESS` to `VERIFIED` when supported by evidence. During later work, keep unaffected `VERIFIED` entries, move affected entries to `NEEDS_REVIEW` when earlier evidence is insufficient, and use `NEEDS_REFACTOR` when a necessary refactor is identified. Use `IN_PROGRESS` during implementation. Return to `VERIFIED` after review and applicable checks pass. Record failed or unexecuted required checks and leave verification open. After successful correction and verification, remove the resolved `@refactor` tag, the associated `@techDebt` and the index reference together.

## 13. Development reporting

Report affected modules and services, new, modified and refactored files, relevant dependencies reviewed, resolved refactoring IDs, remaining technical debt, updated verification status, actual checks, architectural decisions, limitations and blockers. Keep routine reports concise and use the consolidated delivery gate in section 4 before requesting approval to commit and push.

## 14. Business use-case inventory and project status

Maintain approved actor workflows in `docs/USE-CASE-INDEX.json`. Preserve established IDs and record the primary milestone, actors, prompt sections, scoped implementation, persistence, verification evidence, workflow dependencies and linked technical implementation IDs. Use `IMPLEMENTED`, `PARTIAL`, `PLANNED`, `IN_PROGRESS` and `BLOCKED` for implementation. A blocked workflow needs a documented dependency or decision that prevents implementation. Keep technical contracts, paths, tests and clean-code status in `PROJECT-INDEX.json`. Engineering services and milestones have their own records.

Update only affected entries during development. Scope verification to the functionality exercised and record limits on synthetic or partial evidence. Treat proposed priorities and the development sequence as planning guidance under the approved requirements. Use the roadmap, prerequisites, existing implementation, security and applicable owner approvals to explain the order. When a refactor closes under section 12, record its identifier, technical entry and summary in the technical index's `resolvedRefactors` history. Keep the initial baseline evidence intact.

Refresh `docs/PROJECT-STATUS.md` when the owner requests current status and during the consolidated pre-commit review. Record the inspected commit and branch, date, quality checks, GitHub findings, milestone assessments, changes since the prior report, proposed sequence and blockers in `docs/PROJECT-STATUS-EVIDENCE.json`. Generate the report with `npm run docs:status`. Compute implementation counts and completion percentage from the inventories, and present persistence, production readiness and clean-code verification independently. `npm run docs:code:check` validates cross-references during development. `npm run docs:check` additionally verifies the consolidated report and DOCX copies.
