# Prompt05 — Codex development workflow

Product Flow | Specification v0.0.2 | 2026-11-29 | Development workflow

## 1. Agent contract

Read AGENTS.md and use `PROJECT-INDEX.json` as the primary navigation and status reference before edits. Identify the relevant service, module or use case and retrieve the applicable requirements and supporting documentation. Approved master prompts remain canonical for business requirements.

Prioritize services under implementation, refactoring, testing or review. Read finalized service contracts when dependencies require them. Retrieve complete finalized implementations when necessary to investigate behavior, verify compatibility or make an approved change. Treat finalized status as a work status and evaluate defects on their evidence. Preserve contract compatibility and reopen finalized work when approved requirements affect it. Avoid repeatedly analyzing unrelated files.

Keep index entries concise. Reuse stable service identifiers across refactors and keep repository-relative source paths accurate. Track implementation, persistence and documentation status separately. Synchronize the index with affected documentation during consolidated pre-commit preparation.

Reuse confirmed answers; ask about material business, security or architectural ambiguity, decide minor implementation details independently and disclose them. Do not silently expand scope. Work in small testable increments; implement first, measure, refactor continuously. Apply the mandatory clean-code standard in section 9. Never claim tests, commit, push or deployment without actual evidence.

## 2. Layering and security

`src/app`, `src/components` and `src/features` handle Next.js presentation. `src/domain` owns persistence-independent entities and invariants. `src/application` owns interface-based services, DTOs, validation, workflows and transaction boundaries. `src/infrastructure` implements persistence, authentication and other external adapters. `src/server` provides trusted actions, authorization, configuration and composition. Shared framework-independent types and helpers live in `src/types` and `src/lib`.

Apply SOLID with focused responsibilities, compatible substitutes, narrow contracts, adapter extension and dependency inversion. Use readable names, shared schemas, composition and small functions. Domain and application code depend on inward-facing abstractions. Construct dependencies with TypeScript factories in `src/server/composition` and use constructor injection in services. REST handlers, Server Components and Server Actions resolve services there. Use shared scope for immutable infrastructure, request scope for contextual services and transaction scope for repositories that share a transaction client. Client bundles receive browser-safe DTOs, schemas and Server Action references.

Trusted handlers select stable action codes and validate verified session identity, account status, current grants, resource ownership, allocations and sensitive fields. The protected source registry maps actions to database permissions. Super Admin bypasses RBAC only. Keep client-provided permissions, costs and totals outside trusted decisions. Protect RS256 signing keys and credentials. Never log secrets, OTPs, tokens or unnecessary personal data. Preserve integrity with transaction boundaries, concurrency and idempotency safeguards, constraints and audit.

Resolve temporary browser identities through server-only composition. The selector and session endpoint require loopback development and DEV_AUTH_ENABLED=true. Revalidate current account, role and ownership at protected reads and writes.

## 3. Forms and rendering standards

One reusable ConfirmDialog for all create/update/delete mutations and consequential state changes, including soft delete; confirm with accessible modal before POST/PATCH/DELETE/Server Action, cancel without side effects, disable duplicate submission, keep form values on failure. Use appropriate reusable modal components. Validate required fields, type, format, min/max length, numeric ranges, precision and business constraints in Zod on server and client where appropriate. Explicit DB field lengths and schema-compatible limits; server enforces authorization, uniqueness and constraints independently. Return consistent typed success/error responses and localized field errors. Do not reload the entire page after mutation; targeted query invalidation/cache updates and selective route revalidation. Isolate component state, avoid unnecessary parent/child renders, use stable keys and props, memoize only when profiling supports it. Use route chunking and dynamic import for expensive optional components; use image variants, server pagination and bounded requests.

## 4. Verification and delivery

Require meaningful TSDoc or JSDoc summaries using `/** ... */` for interfaces and their methods, entities, enums, DTOs, services, repositories, Unit of Work contracts and implementations, and important utility and business logic. Use parameter, return, exception, remarks, example, cross-reference and type-parameter tags where they clarify the actual contract. Document constraints, authorization, transaction scope, retries, rollback and other relevant effects. Update comments as behavior changes and use `@inheritDoc` for complete shared contracts. Pay particular attention to pricing and discounts, FIFO, ownership, role checks, transitions, JSON persistence, hierarchy rules and authentication. Run documentation linting and `npm run docs:code:check` as quality gates.

Use Vitest for unit and integration tests and Playwright for browser tests. Test Zod limits, confirmation, cancellation, failure recovery, mutation without a full-page reload, responsive RTL/LTR, themes and keyboard interactions. Add tests for role changes, object ownership, login, FIFO and other business rules as those modules are introduced.

Master prompt synchronization is a mandatory pre-commit quality gate for every branch. During active development, accumulate implementation, refactoring, bug fixes and requirement revisions without requiring prompt synchronization or DOCX regeneration after each task. Keep source-code documentation, interface summaries and TODO: Fake Data markers current throughout those iterations. This supersedes the previous per-task synchronization requirement.

Before requesting owner approval to commit and push, complete one consolidated review of all changes since the previous commit.

1. Review the Git diff against the latest approved requirements. Verify source documentation and TODO: Fake Data markers.
2. Review `PROJECT-INDEX.json`, all five canonical Markdown master prompts it lists, AGENTS.md, README.md, CHANGELOG.md, `docs/FAKE-DATA-TRACKING.md`, and relevant architecture and use-case documents and migration drafts. Synchronize affected index entries, paths and statuses with affected documentation and record the accumulated changes in CHANGELOG.md. Distinguish approved requirements, implemented functionality, pending functionality and proposed architecture. Avoid duplicating requirements or adding unapproved business rules.
3. Regenerate the DOCX copies with `node scripts/generate-master-prompts.cjs`. Verify with `node scripts/generate-master-prompts.cjs --check` and `npm run docs:check`.
4. Run the applicable quality gates, including `npm ci`, formatting, documentation checks, lint, type checking, unit and integration tests, browser tests and the production build. Verify that credentials, secrets, real customer data and runtime files are excluded from the proposed commit.
5. Prepare a consolidated implementation report with actual check results, limitations and a proposed Conventional Commit message. Request explicit owner approval before committing or pushing. Commit implementation and synchronized documentation together after approval. Follow Prompt04 for remote changes and obtain separate owner approval before merging a pull request.

Review of a migration draft leaves SQL Server access and migration execution subject to explicit owner approval.

## 5. Approved milestone roadmap

01 Foundation provides Next.js, strict TypeScript, the minimal localized landing and layouts, reusable confirmation, a synthetic server-side grid, Docker and CI configuration. 02 Initial UI refines navigation, accessibility and separate area shells. 03 Authentication/RBAC covers password, OTP, JWT and permission design. 04 Products/media covers categories, units, variants, pricing and optimized media. 05 Purchases/inventory covers suppliers, batches, FIFO, movements and allocations. 06 Customers covers profiles, classification, debt and pricing. 07 Orders covers draft, acceptance, PDF/link preview, final offers, completion and returns. 08 Club covers membership, loyalty and rewards. 09 Reports/dashboard covers metrics and exports. 10 Hardening covers performance, accessibility, security, tests and deployment readiness. The database execution freeze applies to each milestone until explicit approval per Prompt01.

The refactored foundation adds typed repository ports, in-memory adapters, Unit of Work, explicit composition and an isolated RS256 implementation. Milestone 03 owns production authentication endpoints and session persistence.

## 6. ServerDataGrid contract

Use one typed client component for application tables. Requests contain `page`, `pageSize`, `search`, `filters`, `sortBy` and `sortOrder`. The response contains `items`, `total`, `page`, `pageSize` and `totalPages`. REST query filters use `filter.<field>` and only declared fields and values are accepted. Default size choices are 10, 25, 50 and 100. Validate bounds and reject unsupported or repeated values.

The server validates input, enforces authorization when available, applies search, applies all filters, counts filtered records, sorts with a stable secondary key, and paginates in that order. Requests beyond the final page return an empty items array and the actual filtered count. Zero results yield zero totalPages. Production data stays in the repository and only the requested page goes to the browser. Obsolete client fetches can be canceled and relevant queries are refreshed after a successful mutation.

The synthetic example exposes `GET /api/v1/demo/items`. Successful results use `{ ok: true, data }` and errors use `{ ok: false, error: { code, fields? } }`. Use stable validation codes for localizable form errors and keep unexpected error details off the wire.

## 7. Repositories and Unit of Work

Define segregated generic read and write contracts with distinct entity, ID, create, update and query types. Reuse the grid contract for repository lists. Use specialized ports for lookups, FIFO, ownership and business workflows. Keep Prisma query objects inside infrastructure. Expose soft deletion only where the entity supports it. Preserve completed business records and history.

Use a transaction callback that supplies all participating repositories. The reference in-memory implementation stages changes against a shared snapshot, publishes once on success and discards changes on operation failure. It rejects overlapping or nested calls on the same instance. Cover substitution, atomic publication, rollback and error propagation in tests. Future Prisma adapters share one interactive transaction client, with isolation and concurrency controls selected for each workflow. SQL Server transaction behavior requires separate verification after database approval.

## 8. Mandatory fake data tracking

Use the exact text `TODO: Fake Data - Replace with SQL Server persistence using Prisma.` in the appropriate comment syntax wherever code creates, generates, reads or manages temporary fake business data. Mark hardcoded records and development identities, mock authentication, fixture loaders, JSON and in-memory repositories, temporary Unit of Work implementations, simulated services, synthetic API responses, dashboard statistics, report calculations, inventory, orders, invoices and dependency injection registrations for temporary providers.

Also mark temporary authentication implementations with the exact text `TODO: Fake Data - Replace with real authentication and SQL Server.`

Keep standard JSON fixtures free of comments. Register the fixture file paths and mark their loaders and repositories. For each temporary implementation, record the module, source paths, JSON data path, purpose, current implementation, planned SQL Server replacement, repository interface, named migration draft and status in `docs/FAKE-DATA-TRACKING.md`. Supported statuses are `FAKE`, `READY_FOR_MIGRATION`, `MIGRATED`, `VERIFIED` and `REMOVED`. Apply the rule to existing implementations and future changes.

During final database integration, search the full project for `TODO: Fake Data` and reconcile the results with the inventory. Replace temporary persistence providers with Prisma repositories and preserve service and dependency injection contracts. Verify business workflows against SQL Server before removing temporary runtime code and its markers. Retain isolated test fixtures where needed. Migration execution requires explicit owner approval.

The local order implementation keeps seed JSON read-only and publishes new mutable JSON generations through `JsonUnitOfWork`. Each generation is staged fully before publication, and concurrent conflicts are retried against the latest snapshot. Keep writes behind the application interfaces and run validation and authorization on the server. Use explicitly selected Development Admin, Seller A and Seller B browser sessions to verify management and ownership boundaries.

For missing product images follow AGENTS.md and keep docs/MEDIA-FILES.md current. Test that placeholders and hidden images preserve catalog and order functionality.

## 9. Mandatory project-wide clean-code standard

Apply this standard to all new and modified first-party code across the project. Review finalized modules when undertaking a project-wide refactor. Keep the existing business rules, public contracts, security boundaries, dependency direction and user-visible behavior unless the owner approves a separate change.

- Apply Single Responsibility and the other SOLID principles. Keep functions and components focused, separate business decisions from presentation and delivery, and follow section 2 for dependency injection. Keep closely related code together. Split modules when the responsibility or contract warrants it.
- Choose names that explain what a value represents or what an operation does. Prefer clear arrow functions where suitable. Use guard clauses for invalid or exceptional cases when they clarify the main path. Remove unnecessary branching, duplicated decisions and dependencies. Reuse existing helpers and abstractions where they express the same behavior.
- Keep strict TypeScript and reuse shared contracts at boundaries. Document intent, constraints and side effects with meaningful TSDoc or JSDoc as specified in section 4. Maintain fake-data markers under section 8.
- Refactor in small, reviewable module-level changes. Run regression checks against the normal entry points, and report actual results, decisions, remaining work and blockers under section 4.
