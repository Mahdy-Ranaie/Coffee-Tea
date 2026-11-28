# Product Flow — agent instructions

Read all five canonical Markdown master prompts in docs/master-prompts before any task:

- Prompt01-Project-initialization.md (business, data, architecture)
- Prompt02-Reference-design.md (UI, performance, media)
- Prompt03-Homepage.md (routes, layouts, workflows)
- Prompt04-GitHub-workflow.md (branch, CI, release, documentation)
- Prompt05-Codex-development-workflow.md (engineering and tests)

Implement incrementally. Ask about material ambiguities and disclose independent choices. Use ServerDataGrid for application data tables, with allowlisted server search, filters, stable sorting, counts and bounded pagination. Use ConfirmDialog before create, update, delete and soft-delete operations. Validate inputs on the server and enforce server authorization when identity is available. Preserve form values and grid state during targeted query updates.

Apply SOLID through focused application services, typed ports and constructor injection. Keep the domain and application independent of concrete infrastructure. Resolve services through server-only composition and scope mutable request and transaction dependencies to their work. Use the shared grid query for repository lists, specialized ports for domain operations and transaction-scoped repositories for atomic workflows. See `docs/architecture/` for the layer, lifetime and Unit of Work policies.

Use RS256 for access tokens and resolve verification keys through trusted `kid` configuration. Use ephemeral RSA keys in tests. Keep credentials and current permissions in server-side account, session and authorization workflows. Login and refresh persistence remain part of Milestone 03.

Local staff development resolves the synthetic identity through server composition when `NODE_ENV=development` and `DEV_AUTH_ENABLED=true`. The `npm run dev` launcher binds to loopback. Use the shared staff identity check at protected pages, data access, REST handlers and Server Actions. Apply normal workflow validation, inventory checks, confirmation and status transitions.

Use synthetic data and replaceable repositories during the database freeze. Keep SQL Server and Prisma as the future stack. Draft descriptive migrations in `docs/migrations/drafts/` and document their purpose, dependencies and proposed changes. Database creation, connections, schema changes, migrations, Prisma db push and seeds require explicit owner approval of the final design and execution.

Mark all temporary fake business data and the code that generates, reads, manages or injects it with the exact text `TODO: Fake Data - Replace with SQL Server persistence using Prisma.`. Use the file type's comment syntax. Preserve valid JSON and record fixture paths in `docs/FAKE-DATA-TRACKING.md` alongside marked loaders and repositories. Keep the inventory current for existing and new implementations, including test fixtures. Search the project for `TODO: Fake Data` during database integration and remove markers only after the corresponding SQL Server replacements have been verified.

Also mark temporary authentication with `TODO: Fake Data - Replace with real authentication and SQL Server.`

Review all five prompts for each change. Update affected canonical Markdown, regenerate matching Word files with `node scripts/generate-master-prompts.cjs`, verify with `--check`, update CHANGELOG.md and relevant docs, and record actual quality-gate results. Keep real customer data and secrets out of the repository.

Prepare local branches and review changes before delivery. Get explicit owner approval before committing or pushing. Creating remote branches, opening pull requests, merging and tagging releases also require explicit authorization. A pull request targets develop and has a separate owner approval gate before merge.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
