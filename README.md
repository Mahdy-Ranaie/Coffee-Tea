# Product Flow

Product Flow is a single-shop retail and wholesale management application for coffee and tea. Approved business workflows use SQL Server. The demo and browser test fixtures remain isolated from normal business persistence.

## Run locally

Use Node.js 22.13 or newer in the Node 22 line and npm. The approved stack uses the Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn-style Radix components, Zod and TanStack Query.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. To override the Jalali display time zone, copy `.env.example` to `.env.local` and set `SHOP_TIME_ZONE`. The default is `Asia/Tehran`. Persian is the default language. The header also supports Arabic and English.

Choose Modern Blue, Classic Coffee or Classic Tea in the header. Content color and Light, Dark or System display mode persist in separate cookies. Modern Blue and System are the defaults.

| Route                 | Application behavior                                                 |
| --------------------- | -------------------------------------------------------------------- |
| `/`                   | Separate Customer and Staff entry choices                            |
| `/catalog`            | Public multi-view catalog with persisted products and selling prices |
| `/demo`               | Sample grid, modal and confirmed label edit                          |
| `/auth/login`         | Development selector and opt-in credential flow                      |
| `/account/profile`    | Shared, read-only profile for the current staff or customer account  |
| `/customer/dashboard` | Read-only profile, recent visible orders and invoice summaries       |
| `/staff/dashboard`    | Staff dashboard with gated local development access                  |

### Local development sign-in

Set `DEV_AUTH_ENABLED=true` and `DEV_CREDENTIAL_AUTH_ENABLED=true` in the ignored `.env.local`. Normal development uses the restricted SQL Server connection settings for `ProductFlow_Dev`. Sign in at `/auth/login` with an approved enrolled synthetic account. Use separate browser profiles to test independent sessions. The fixture generator and temporary credential inventory are for isolated test runs and approved bootstrap. [DATA-SYNC-001](docs/database/DATA-SYNC-001.md)

The customer dashboard shows the signed-in customer's own profile and recent orders that reached confirmation, with final invoice numbers when available. The accountant can open the staff dashboard. Current grants govern order selling and management.

### Local credential sign-in and recovery

Use the synthetic mobile numbers from the generated inventory with the one-time-code or recovery form. Read the latest message for that purpose in `data/runtime/auth-otp/local/`. Set `DEV_AUTH_MAILBOX` to choose another local mailbox name. Keep both local directories private.

Recovery replaces the stored password and revokes all sessions for that account. The SQL Server path persists credential and session state across application restarts. The isolated fixture harness may reset its own state. [Authentication architecture](docs/architecture/AUTHENTICATION-AND-JWT.md)

### Local access settings

Sign in using an authorized test administrator and open **Access settings**. Use Roles and Permissions to review definitions, and Assignments to manage compatible account and permission links where authorized. Role Permissions and Account Roles have independent tabs. Their row menus reuse semantic actions and confirmation dialogs. Current grants govern access to the settings grids and audit. Guarded SQL Server assignment changes and audit survive restarts. [Authorization architecture](docs/architecture/AUTHORIZATION.md)

### Local registration and account provisioning

With both development authentication flags enabled, open **Create customer account** or **Activate account** from sign-in. Use a synthetic mobile and the code from the private local mailbox. After setting a password, sign in normally.

Use **Access settings → Accounts** with the appropriate grants to create pending accounts, choose staff roles, review invitation deadlines and manage lifecycle. An invited recipient opens **Activate account** and verifies the provisioned mobile. Use the existing customer record ID only after authorized review. The server requires one matching, active, unlinked customer record and verifies the mobile before giving access to its history. [Provisioning guide](docs/architecture/ACCOUNT-PROVISIONING.md)

### Seller and administrator orders

Open `/staff/orders` for your orders, `/staff/orders/create` for the customer-first draft editor, or `/staff/admin/orders` with management permission. The seller dashboard links each persisted count to its status filter. Saved drafts can be edited by their creator, and every edit creates a new revision that needs its own customer acceptance. The administrator grid polls every five seconds by default. Set `ORDER_REFRESH_INTERVAL_MS` to a value between 1000 and 60000 to change the cadence.

Sellers record acceptance and submit their own drafts. They may cancel their own drafts or pending orders. Administrators can cancel any order before completion and move pending orders through confirmation, processing, ready and completion.

The synthetic pricing policy is in `data/mock/pricing-policy.json`. A customer-specific unit price takes precedence over the applicable price list. The default applies item, order and optional customer discounts in that order. The alternative best-discount policy picks the largest applicable reduction. The final offer is a separate administrator reduction on the accepted snapshot. Taxes apply to the discounted subtotal and configured charges are added afterward. Line extensions, tax and discounts round half up to a whole IRR. Quantities use fixed scale and each unit defines its permitted precision.

Drafts and confirmation leave allocated quantities available. Completion rechecks current eligibility and deductions, then publishes FIFO movements and actual costs, the immutable final invoice snapshot, audit and status together. Final invoices are downloadable as JSON. Preliminary PDF, final PDF and secure review links are deferred behind the order documents interface. Customer acceptance is recorded on the seller's saved revision after external review.

Immutable seed fixtures live under `data/mock`. Historical development order generations remain under the ignored `data/runtime/orders` archive. Normal application reads and writes go through SQL Server. Isolated fixture tests write to `.cache/fixture-orders` by default or use their own `PRODUCT_FLOW_ORDER_DATA_DIR`. Each test generation contains a full set of collections.

## Architecture and API

Server Components render the route shells and preferences. The demo alone mounts a TanStack Query provider. Its typed ServerDataGrid fetches only the requested page, and the demo label Server Action invalidates the matching grid queries after a confirmed save. The demo uses 124 generated rows, and a confirmed change to PF-001 lives in the current browser for one hour.

The demo route, page and action resolve an interface-based service through server-only composition. The service uses a specialized repository for the demo and a transaction callback over an in-memory snapshot for changes. The request-scoped adapter persists the sample label in a cookie. See the [architecture](docs/architecture/ARCHITECTURE.md), [dependency injection](docs/architecture/DEPENDENCY-INJECTION.md), [repository and Unit of Work](docs/architecture/REPOSITORY-AND-UNIT-OF-WORK.md) and [authentication](docs/architecture/AUTHENTICATION-AND-JWT.md) guides.

```text
GET /api/v1/demo/items?page=1&pageSize=25&search=blend&filter.category=coffee&filter.status=available&sortBy=name&sortOrder=asc
```

The API accepts page sizes of 10, 25, 50 and 100, validates allowed category, status and sort values, and rejects unsupported or repeated query keys. See the [grid contract](docs/master-prompts/Prompt05-Codex-development-workflow.md) for request fields, response envelopes, operation order and page boundaries.

## Checks

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run docs:check
npm run docs:code:check
npm run build
node node_modules/@playwright/test/cli.js install chromium
npm run test:e2e
```

The Playwright suite starts the production build on loopback port 3100 and a development server with an isolated build directory on port 3101. Both receive `DEV_AUTH_ENABLED=true` so tests cover independent local identities and production denial. Set `PLAYWRIGHT_CHANNEL=chrome` or `PLAYWRIGHT_CHANNEL=msedge` to use an existing browser. CI uses bundled Chromium. Browser coverage includes the live REST route, responsive RTL/LTR, preferences, keyboard confirmation, cancel, retry and query refresh after a save.

The Dockerfile builds a standalone production image. With Docker available, run `docker build -t product-flow .` and `docker run --rm -p 3000:3000 product-flow`.

Run `npm run docs:code` to generate the TypeDoc reference in the ignored `docs/api-reference/` directory. ESLint checks source documentation summaries and tags. Keep doc comments current when contracts or business rules change.

See the [project status report](docs/PROJECT-STATUS.md) for the inspected baseline, verification evidence and known limitations.

## Status and specifications

The public catalog uses a placeholder where product images are missing. Bilingual reads and title writes remain subject to the reviewed MULTILINGUAL-001 rollout. PROFILE-001 provides read-only self-service and awaits signed-in owner acceptance. UI-FORM-001 standardizes form presentation, with manual checks still pending. [Multilingual rollout](docs/database/MULTILINGUAL-001.md) · [Profile acceptance](docs/use-cases/UC-025-own-profile.md#manual-acceptance-checklist)

SQL Server and Prisma provide authoritative business persistence for the approved development workflows. DATABASE-CLOSURE-001 completed on December 5, 2026. Primary SQL Server mode requires explicit target and restricted connection settings and fails closed if they are unavailable. Future database changes retain their separate approval gates. [Database closure and recovery evidence](docs/database/DATABASE-CLOSURE-001.md)

DB-SIMPLIFY-002 establishes ProductFlow_Dev as the sole development database through the established restricted runtime and guarded executor pools. Use the established ProductFlow_App runtime identity and ProductFlow_GuardedWriter guarded executor identity, each via its existing restricted server-only connection and reused Prisma pool. The migration and authorized administration account sa is handled through the separate existing owner credential workflow and is rejected by both application connection factories. Perform migration preflight, execution, reconciliation and verification directly on ProductFlow_Dev. Preserve historical isolated and rehearsal evidence; development requires no additional database creation. Retain separate exact artifact approvals, applicable verified checksummed backup files, transaction and rollback safeguards. Activate Without OTP remains disabled pending the credential-establishment decision. [Active policy](docs/master-prompts/Prompt05-Codex-development-workflow.md#db-simplify-002--sole-development-database-policy) · [Historical execution checkpoint](docs/use-cases/UC-005-account-provisioning.md#isolated-rehearsal-checkpoint)

The confirmed development target is `ProductFlow_Dev` on `c23018\MYSQL` (SQL Server 2022 Enterprise). [ADR-25](docs/database/ADR-25-DEVELOPMENT-SQL-SERVER-EDITIONS.md) allows SQL Server 2022 Developer and Enterprise in the approved development environment.

Development accounts and roles reference protected STAFF or CUSTOMER classifications. The stable codes govern staff and order authorization. See the [authentication architecture](docs/architecture/AUTHENTICATION-AND-JWT.md) and [account type migration draft](docs/migrations/drafts/0008_account_types_reference_draft.sql).

Track temporary fake business data, the affected code and each planned Prisma replacement in the [fake data inventory](docs/FAKE-DATA-TRACKING.md).

Start with the [business use-case inventory](docs/USE-CASE-INDEX.json) for workflows, prerequisites and status. Follow its references to [PROJECT-INDEX.json](PROJECT-INDEX.json) for technical contracts, source paths, tests and clean-code verification. `npm run docs:code:check` validates both inventories, source tags and TypeDoc. Update the [report evidence](docs/PROJECT-STATUS-EVIDENCE.json) and run `npm run docs:status` to refresh the consolidated snapshot.

The [approved Markdown master prompts](docs/master-prompts/) define business requirements. Follow the affected-file lifecycle in [Prompt05](docs/master-prompts/Prompt05-Codex-development-workflow.md#10-development-lifecycle-and-affected-files) and the consolidated pre-commit review in [AGENTS.md](AGENTS.md). See [CHANGELOG.md](CHANGELOG.md) for recorded changes. Commit and push require explicit owner approval. The pull request targets `develop` and requires separate owner approval to merge.
