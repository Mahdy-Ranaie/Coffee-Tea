# Product Flow

Product Flow is a single-shop retail and wholesale management application for coffee and tea. Milestone 01 establishes the application shell and a working synthetic-data demo.

## Run locally

Use Node.js 22.13 or newer in the Node 22 line and npm. The approved stack uses the Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn-style Radix components, Zod and TanStack Query.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. To override the Jalali display time zone, copy `.env.example` to `.env.local` and set `SHOP_TIME_ZONE`. The default is `Asia/Tehran`. Persian is the default language. The header supports Arabic, English, and light, dark and system themes.

| Route                 | Foundation behavior                                                     |
| --------------------- | ----------------------------------------------------------------------- |
| `/`                   | Separate Customer and Staff entry choices                               |
| `/catalog`            | Public catalog shell with links to the customer area and synthetic demo |
| `/demo`               | Sample grid, modal and confirmed label edit                             |
| `/auth/login`         | Sign-in shell or redirect to the staff dashboard in enabled development |
| `/customer/dashboard` | Customer entry shell                                                    |
| `/staff/dashboard`    | Staff dashboard with gated local development access                     |

### Local staff access

Set `DEV_AUTH_ENABLED=true` in the ignored `.env.local` file and restart with `npm run dev`. The development server listens on loopback. With the flag enabled in development, the dashboard opens as Development Super Admin, the staff layout displays a development-mode indicator, and `/auth/login` redirects to the dashboard. Outside enabled development, staff navigation redirects to the sign-in shell. [Staff dashboard](http://localhost:3000/staff/dashboard)

Use `DEV_AUTH_PROFILE=admin` for the default Development Super Admin with both order roles. Set `seller` or `seller2` in `.env.local` and restart to exercise two distinct seller identities with no management privilege. The profile is selected by server configuration. [Authentication guide](docs/architecture/AUTHENTICATION-AND-JWT.md)

### Seller and administrator orders

Open `/staff/orders` for your orders, `/staff/orders/create` for the customer-first draft editor, or `/staff/admin/orders` with management permission. The seller dashboard links each persisted count to its status filter. Saved drafts can be edited by their creator, and every edit creates a new revision that needs its own customer acceptance. The administrator grid polls every five seconds by default. Set `ORDER_REFRESH_INTERVAL_MS` to a value between 1000 and 60000 to change the cadence.

Sellers record acceptance and submit their own drafts. They may cancel their own drafts or pending orders. Administrators can cancel any order before completion and move pending orders through confirmation, processing, ready and completion.

The synthetic pricing policy is in `data/mock/pricing-policy.json`. A customer-specific unit price takes precedence over the applicable price list. The default applies item, order and optional customer discounts in that order. The alternative best-discount policy picks the largest applicable reduction. The final offer is a separate administrator reduction on the accepted snapshot. Taxes apply to the discounted subtotal and configured charges are added afterward. Line extensions, tax and discounts round half up to a whole IRR. Quantities use fixed scale and each unit defines its permitted precision.

Drafts and confirmation leave allocated quantities available. Completion rechecks current eligibility and deductions, then publishes FIFO movements and actual costs, the immutable final invoice snapshot, audit and status together. Final invoices are downloadable as JSON. Preliminary PDF, final PDF and secure review links are deferred behind the order documents interface. Customer acceptance is recorded on the seller's saved revision after external review.

Immutable seed fixtures live under `data/mock`. Mutable generations live under the ignored `data/runtime/orders` directory and survive normal restarts. Use `PRODUCT_FLOW_ORDER_DATA_DIR` to select an isolated runtime directory for tests. Each published generation contains a full set of mutable collections so readers see a complete transaction. The development adapter retains prior generations.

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
npm run build
node node_modules/@playwright/test/cli.js install chromium
npm run test:e2e
```

The Playwright suite starts the production build on loopback port 3100 and a development server with an isolated build directory on port 3101. Both receive `DEV_AUTH_ENABLED=true` so the suite verifies direct staff access and the sign-in redirect in development, as well as denial in production. Set `PLAYWRIGHT_CHANNEL=chrome` or `PLAYWRIGHT_CHANNEL=msedge` to use an existing browser. CI uses bundled Chromium. Vitest covers validation, filtering and stable pagination. Browser coverage includes the live REST route, responsive RTL/LTR, preferences, keyboard confirmation, cancel, retry and query refresh after a save.

The Dockerfile builds a standalone production image. With Docker available, run `docker build -t product-flow .` and `docker run --rm -p 3000:3000 product-flow`.

The seller order workflow passed formatting, lint, type checking, 90 Vitest tests, the production build and Word synchronization. All 11 Playwright tests passed on installed Chrome, including cross-session refresh and the final-invoice download. Docker image and GitHub Actions verification remain pending.

## Status and specifications

The public catalog, customer area and sign-in page are placeholders. The authentication foundation includes password and OTP contracts, Zod input schemas and a server-only RS256 access-token adapter. Public routes and temporary staff access run with the JWT settings in `.env.example` unset. Milestone 03 covers live sign-in, account management, refresh token persistence and dynamic RBAC. Persistent catalog data, media processing and business modules are future work.

SQL Server and Prisma are the approved future data stack. The database freeze applies until the owner explicitly approves the final design and execution. The [comment-only checkpoint](docs/migrations/drafts/0001_foundation_no_schema_changes.sql) records the foundation schema status.

Track temporary fake business data, the affected code and each planned Prisma replacement in the [fake data inventory](docs/FAKE-DATA-TRACKING.md).

Read [AGENTS.md](AGENTS.md), [CHANGELOG.md](CHANGELOG.md) and the [five canonical master prompts](docs/master-prompts/). Markdown is canonical. Run `node scripts/generate-master-prompts.cjs` to regenerate Word copies and `node scripts/generate-master-prompts.cjs --check` to verify them. Commit and push require explicit owner approval. The pull request targets `develop` and requires separate owner approval to merge.
