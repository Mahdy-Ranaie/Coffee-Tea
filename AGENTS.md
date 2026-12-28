# Product Flow — agent instructions

Start requirement analysis with `PROJECT-INDEX.json` and the approved Markdown master prompts in `docs/master-prompts/`. Identify the affected business workflows in [USE-CASE-INDEX.json](docs/USE-CASE-INDEX.json), then follow their technical entries, contracts and tests. Review applicable requirements before implementation and apply the mandatory compliance gate in Prompt05 section 1 as code is written.

Follow [Prompt05 sections 9–13](docs/master-prompts/Prompt05-Codex-development-workflow.md#9-mandatory-project-wide-clean-code-standard). Identify affected source paths and direct dependencies, retrieve relevant contracts and implementations, and check the affected scope for `@refactor` and `@techDebt`. Preserve contract compatibility and reopen verified or finalized work when the evidence justifies it. Reuse baseline evidence and obtain explicit owner authorization for subsequent project-wide reviews or refactors.

Implement incrementally. Ask about material ambiguities and disclose independent choices. Use ServerDataGrid for application data tables, with allowlisted server search, filters, stable sorting, counts and bounded pagination. Use ConfirmDialog before create, update, delete and soft-delete operations. Validate inputs on the server and enforce server authorization when identity is available. Preserve form values and grid state during targeted query updates.

Apply SOLID through focused application services, typed ports and constructor injection. Keep the domain and application independent of concrete infrastructure. Resolve services through server-only composition and scope mutable request and transaction dependencies to their work. Use the shared grid query for repository lists, specialized ports for domain operations and transaction-scoped repositories for atomic workflows. See `docs/architecture/` for the layer, lifetime and Unit of Work policies.

Apply [DB-QUERY-001](docs/master-prompts/Prompt05-Codex-development-workflow.md#db-query-001--mandatory-database-query-policy) to affected database paths. Verify statement counts, projections, relationship loading, repeated authorization reads and request frequency with focused evidence. Preserve bounded grids, authorization and transaction invariants. Use authorized diagnostics and keep sensitive values out of the evidence.

Across all entity repositories, compose complete authorized predicates, search, filters, projections, sorting, paging and counts in the database for collection methods with custom query parameters. Return only matching records and required attributes. Review all applicable collection methods and refactor only confirmed violations. Exclude single-record reads such as `GetById` and `GetByCode` from mandatory collection refactoring. Their existing security and correctness contracts still apply.

Use RS256 for access tokens and resolve verification keys through trusted `kid` configuration. Use ephemeral RSA keys in tests. Keep credentials and current permissions in server-side account, session and authorization workflows. Login and refresh persistence remain part of Milestone 03.

Keep protected account classifications behind the read-only `IAccountTypeRepository` and validate the reference set against the `AccountType` enum. Resolve user and role foreign keys to stable codes before authorization. Require active and compatible role assignments and restrict Super Admin to staff.

Document new and changed interfaces and their methods, service contracts, repositories, Unit of Work implementations, entities, enums, DTOs and important business logic with meaningful `/** ... */` comments. Cover input constraints, results, actual exceptions, authorization, side effects and transaction boundaries where applicable. Update documentation when behavior or the contract changes. Reuse complete interface documentation with `@inheritDoc`. Validate with ESLint and `npm run docs:code:check`. Keep generated `docs/api-reference/` out of Git.

Local development sign-in uses the regular password or OTP workflow with synthetic accounts when `NODE_ENV=development` and both `DEV_AUTH_ENABLED` and `DEV_CREDENTIAL_AUTH_ENABLED` are true. The `npm run dev` launcher binds to loopback. Keep the generated readable credential inventory under ignored `data/local/`. Use the shared staff identity check at protected pages, data access, REST handlers and Server Actions. Apply normal workflow validation, inventory checks, confirmation and status transitions.

Apply owner-approved [DB-SIMPLIFY-002](docs/master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy). Use ProductFlow_Dev as the sole development database with the established restricted runtime and guarded executor Prisma pools. Use the established ProductFlow_App runtime identity and ProductFlow_GuardedWriter guarded executor identity, each via its existing restricted server-only connection and reused Prisma pool. The migration and authorized administration account sa is handled through the separate existing owner credential workflow and is rejected by both application connection factories. Perform migration preflight, execution, reconciliation and verification directly on ProductFlow_Dev. Eliminate mandatory creation of backup-verification, rehearsal, isolated and temporary databases. Keep offline checks on synthetic fixtures and preserve historical DB-SIMPLIFY-001 evidence and pinned artifacts. Retain certificate validation, least privilege, guarded transactions, audit, applicable checksummed backup-file verification, rollback and recovery safeguards. Draft migrations in `docs/migrations/drafts/`. Separate approval remains required for exact database execution artifacts, credential or permission changes and destructive restoration.

Mark all temporary fake business data and the code that generates, reads, manages or injects it with the exact text `TODO: Fake Data - Replace with SQL Server persistence using Prisma.`. Use the file type's comment syntax. Preserve valid JSON and record fixture paths in `docs/FAKE-DATA-TRACKING.md` alongside marked loaders and repositories. Keep the inventory current for existing and new implementations, including test fixtures. Search the project for `TODO: Fake Data` during database integration and remove markers only after the corresponding SQL Server replacements have been verified.

Also mark temporary authentication with `TODO: Fake Data - Replace with real authentication and SQL Server.`

Use owner-provided product images only. Never create artificial or AI-generated product images or automatically download external images. For missing media, record the product name, ID or SKU, required filename, recommended resolution and format, destination directory and intended usage in `docs/MEDIA-FILES.md`, and ask the owner to obtain and supply the files. Keep workflows usable with the shared placeholder. Preserve owner-provided originals and generate resized, compressed, thumbnail, WebP or AVIF derivatives separately. Existing images require owner approval before deletion.

Maintain source documentation, tracking tags and TODO: Fake Data markers throughout development. Use stable index identifiers and current repository-relative paths. Update affected `cleanCode` entries and record actual verification separately from implementation, persistence and documentation status. Synchronize accumulated changes during the mandatory pre-commit gate before requesting owner approval for any branch. Follow Prompt05 for the document review, DOCX regeneration and validation, quality checks, consolidated report and proposed Conventional Commit message. Keep real customer data and secrets out of the repository.

Update affected business use-case records during development. Refresh [PROJECT-STATUS.md](docs/PROJECT-STATUS.md) during pre-commit preparation and when the owner requests current status. Follow Prompt05 section 14 for report evidence, generation and validation.

Follow the approved [QA-001 requirements](docs/QA-001-COMPREHENSIVE-VERIFICATION.md), [OPT-001 testing policy](docs/OPT-001-INCREMENTAL-TESTING.md) and Prompt05 for focused checks, milestone and delivery regression, optional coverage and centralized verification evidence.

Apply owner-approved [OPT-003](docs/master-prompts/Prompt04-GitHub-workflow.md#opt-003--parallel-incremental-git-delivery). **ONE FEATURE — ONE PULL REQUEST.** Keep functional development active while preparing each independent delivery in an isolated worktree targeting develop.

Apply [OPT-004](docs/master-prompts/Prompt05-Codex-development-workflow.md#opt-004--minimum-functional-delivery) as a permanent global policy alongside OPT-001, OPT-002 and OPT-003. Prioritize minimum approved CRUD and essential services. Freeze further Inventory development and retain its verification and reconciliation gates.

Prepare local branches and review changes before delivery. Get explicit owner approval before committing or pushing. Commit the implementation and synchronized documentation together. Creating remote branches, opening pull requests, merging and tagging releases also require explicit authorization. A pull request targets develop and has a separate owner approval gate before merge.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
