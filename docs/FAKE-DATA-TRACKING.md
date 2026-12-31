# Fake data tracking

Record every temporary implementation that creates, generates, reads or manages fake business data. Add this exact TODO text beside the relevant code and use the comment syntax for the file type.

```ts
// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
```

The marker also applies to fixture loaders, in-memory repositories and Unit of Work implementations, simulated services, synthetic responses, temporary UI calculations and dependency injection bindings. Keep standard JSON valid. Register each JSON fixture path here and mark its loader and repository. The inventory includes TypeScript fixtures, JSON seed data and generated test data.

Temporary authentication also carries the exact marker `TODO: Fake Data - Replace with real authentication and SQL Server.`

The [DB-SQL-001 generator](../scripts/generate-db001-sql.cjs) reads the [20 registered clean fixture files](database/FIXTURE-IMPORT-MANIFEST.json) and projects synthetic development rows into the initial migration. The [DB-EXEC-001 generator](../scripts/prepare-db001-execution.cjs) reads those synthetic rows from the migration to generate read-only seed reconciliation checks. The initial migration excludes local credentials, runtime data and archived snapshots.

The [foundation checkpoint](migrations/drafts/0001_foundation_no_schema_changes.sql) and [seller order draft](migrations/drafts/0007_seller_order_workflow_draft.sql) are comment-only. The order workflow also uses tracked JSON fixtures under `data/mock`. Schema implementation remains subject to approval.

## Replacement status

| Status                | Meaning                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `FAKE`                | A temporary implementation or isolated test fixture is in use.                                                      |
| `READY_FOR_MIGRATION` | The replacement and its draft are ready for review.                                                                 |
| `MIGRATED`            | The approved SQL Server migration is applied and the Prisma replacement is wired. Workflow verification is pending. |
| `VERIFIED`            | The corresponding workflow has passed verification against SQL Server.                                              |
| `REMOVED`             | The temporary runtime implementation was removed after verification.                                                |

## Final database integration

DB-R08 enrolled the approved synthetic hashes and verified primary SQL Server-only application workflows. The local application explicitly targets the primary database. Normal writes reopened on December 5, 2026 after owner verification of the final backup. SQL Server is authoritative for active application business persistence. Retained fixture providers are tracked for test and deferred use. The approved hash enrollment reads `data/local/synthetic-password-hashes.json` through [the primary bootstrap](../scripts/bootstrap-primary-credentials.cjs). The SQL Server path remains independent of temporary JSON business persistence. Keep existing fixture markers until their verification and retirement gates pass.

The owner accepted DATA-SYNC-001 on December 5, 2026. All 413 seed rows matched after Unicode-safe comparison, and the owner accepted the current SQL values for customers 5 and 11. The four archived orders and dependents remain historical test snapshots outside active reconciliation. Fixture tests use a separate workspace. [Inventory and reconciliation](database/DATA-SYNC-001.md)

1. Search the complete project for `TODO: Fake Data` and review each hit against this inventory, including registered fixture locations.
2. Replace temporary persistence providers with Prisma repositories backed by SQL Server. Preserve service interfaces and dependency injection contracts. Execute migrations only with explicit owner authorization.
3. Verify the affected business workflows against SQL Server and record the result in the inventory.
4. Remove temporary runtime implementations after verification. Keep isolated synthetic test fixtures where necessary.
5. Remove a TODO marker only after its corresponding replacement has been verified. Update the inventory status as the work progresses.

## Current inventory

The QA-001 regression cases use synthetic inputs in `tests/unit/domain-value-contracts.test.ts`, `tests/integration/client-transport.test.ts`, `tests/integration/order-http-contracts.test.ts`, `tests/integration/repository-contracts.test.ts`, and `tests/e2e/administration-states.spec.ts`. Repository tests isolate staged snapshots under ignored `.cache/qa-repository-*/`. Administration browser tests use the Playwright credential profile and a simulated unavailable response before retrying against the real loopback handler. Status `FAKE`.

### UC-006 local credential and session lifecycle

- **Source paths**. `src/server/composition/session-authentication.ts`, `src/server/composition/authentication.ts`, `src/server/authentication/`, `scripts/generate-auth-fixtures.cjs`, `src/infrastructure/authentication/synthetic-credentials.ts`, `src/infrastructure/authentication/memory-authentication-repository.ts`, `src/infrastructure/authentication/local-otp-mailbox.ts`, `src/app/api/v1/auth/[action]/route.ts` and `src/features/authentication/sign-in-form.tsx`.
- **Fixtures and storage**. `data/mock/users.json`, `data/mock/roles.json`, `data/mock/account-types.json` and `data/mock/customers.json` supply synthetic identities and links. `data/local/synthetic-password-hashes.json` initializes the memory credential store. `data/local/manual-login-accounts.json` is for manual testing only. Playwright uses corresponding generated files under `data/local/playwright/`. Git and deployments exclude these files. OTP HMACs, rate state, recovery grants, refresh hashes, sessions and redacted audit are process-local. The ignored `data/runtime/auth-otp/` directory contains local delivery messages.
- **Verification fixtures**. `tests/integration/authentication-lifecycle.test.ts` injects synthetic accounts, an isolated store and test keys. `tests/integration/synthetic-authentication.test.ts` initializes the full fixture set in a disposable root. `tests/e2e/development-identity.ts` reads Playwright credentials and `tests/e2e/development-otp.ts` reads the Playwright OTP mailbox.
- **Replacement**. Implement the `IAuthenticationAccounts` and `IAuthenticationRepository` ports with approved Prisma adapters and `IOtpDelivery` with the approved SMS provider. See `0009_authentication_session_lifecycle_draft.sql`. Status `FAKE`.

### UC-007 local authorization and settings

- **Seeds**. `data/mock/account-types.json`, `data/mock/users.json` and `data/mock/roles.json` preserve the existing IDs. `src/infrastructure/persistence/repositories/in-memory/authorization-seed.ts` projects the initial assignments, permission definitions and protected mappings.
- **Runtime**. `src/server/composition/authorization.ts`, `src/server/composition/accounts.ts`, `src/infrastructure/persistence/repositories/in-memory/authorization-repository.ts` and `authorization-grid.ts` bind process-memory writes, audit and server-paged reads. The staff settings page, `src/features/authorization/` and the versioned authorization route consume this local provider.
- **Isolated SQL Server replacement**. With `PRODUCT_FLOW_PERSISTENCE=sqlserver`, authentication, registration, activation, account and role administration, customer reads, catalog, pricing, orders, revisions, invoices and inventory use the restricted SQL Server repositories or guarded procedures. The application surfaces connection failures and disables the fixture-only demo routes in this mode. Test fixtures and temporary adapters for other configurations remain tracked. The local OTP mailbox is a delivery adapter. Challenge and proof state are stored in SQL Server.
- **Test fixtures**. `tests/unit/rbac-role-regrant.test.ts` uses a synthetic actor, assignment results and a mocked guarded transaction without SQL access. `tests/unit/authorization-registry.test.ts`, `tests/integration/dynamic-authorization.test.ts` and `tests/e2e/dynamic-authorization.spec.ts` exercise isolated synthetic authorization. The updated order, catalog and classification tests retain their synthetic actors and data.
- **Replacement**. Implement `IAuthorizationReader`, transaction repositories and `IAuthorizationUnitOfWork` with approved Prisma adapters. Preserve role and assignment histories and share the protected account directory with authentication. See [dynamic RBAC draft](migrations/drafts/0010_dynamic_rbac_draft.sql). Status `FAKE`.

### UC-005 verified registration and provisioning

- **Seeds and reads**. `data/mock/users.json`, `data/mock/roles.json`, `data/mock/account-types.json` and `data/mock/customers.json` supply original fixtures. `src/infrastructure/persistence/repositories/json/order-store.ts` preserves customer and actor IDs referenced by persisted development orders.
- **Runtime**. The in-memory `authorization-repository.ts` supplies account, customer association, role, invitation, credential, session and audit transaction views. `memory-authentication-repository.ts` binds the existing credential operations. The `provisioning-grid.ts` adapter uses authorized projections. The server account, authorization, session and order composition modules bind the shared state.
- **Presentation and tests**. The account lifecycle extension tests in `tests/unit/account-lifecycle-extensions.test.ts` use synthetic principals and a mocked target reader. The auth onboarding and staff accounts pages, `src/features/provisioning/`, `src/server/provisioning/` and the versioned endpoints exercise the local runtime. `tests/unit/provisioning-contracts.test.ts`, `tests/integration/account-provisioning.test.ts`, `tests/e2e/account-provisioning.spec.ts` and `tests/e2e/development-otp.ts` use synthetic identifiers and private isolated mailbox delivery.
- **Replacement**. Implement `IProvisioningRepository`, `IProvisioningReader` and the shared account, authentication and authorization transaction ports with approved Prisma adapters. Preserve verified associations and historical references. See [account provisioning draft](migrations/drafts/0011_account_provisioning_draft.sql). Status `FAKE`.

### UC-004 Multi-View Product Catalog

| Field                          | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module                         | Public catalog, seller product selection and customer presentation                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Source files                   | `src/infrastructure/persistence/repositories/json/order-store.ts`, `src/infrastructure/persistence/repositories/json/order-repositories.ts`, `src/server/composition/orders.ts`, `src/app/api/v1/catalog/route.ts`, `src/app/api/v1/staff/catalog/route.ts`, `src/app/(public)/catalog/page.tsx`, `src/app/(presentation)/staff/catalog/presentation/page.tsx`, `src/features/catalog/product-catalog.tsx`, `src/features/catalog/catalog-views.tsx`, `tests/integration/product-catalog.test.ts`, `tests/e2e/product-catalog.spec.ts` |
| JSON data files                | `data/mock/product-categories.json`, `data/mock/products.json`, `data/mock/product-variants.json`, `data/mock/units.json`, `data/mock/product-prices.json`, `data/mock/customers.json`, `data/mock/inventory-batches.json` and `data/mock/seller-allocations.json`. Current balances come from ignored order snapshots when present.                                                                                                                                                                                                   |
| Purpose                        | Exercise shared paged product reads, seller allocations, customer-specific pricing and a safe presentation response.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Current implementation         | Shared JSON catalog adapter and read snapshots. Catalog rows use a shared placeholder while owner images are pending. Retained synthetic files and requested replacements are listed in `docs/MEDIA-FILES.md`. Preferences stay in browser cookies.                                                                                                                                                                                                                                                                                    |
| Planned SQL Server replacement | Prisma catalog queries over approved category, product, variant, unit, price, stock and media records. Preserve the service and safe projections.                                                                                                                                                                                                                                                                                                                                                                                      |
| Repository interface           | `IProductCatalogRepository` and `IOrderCatalogRepository`                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Migration draft                | `0007_seller_order_workflow_draft.sql` provides the order dependency. Catalog persistence design is pending.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Replacement status             | `FAKE`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### Account classification fixtures

| Field                          | Entry                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module                         | Authentication and account classification                                                                                                                                                                                                                                                                                                                                                          |
| Source files                   | `src/infrastructure/persistence/repositories/json/account-repositories.ts`, `src/infrastructure/persistence/repositories/json/order-repositories.ts`, `src/infrastructure/authentication/synthetic-credentials.ts`, `src/server/composition/accounts.ts`, `src/server/composition/authentication.ts`, `tests/unit/account-classification.test.ts`, `tests/unit/local-authentication-gates.test.ts` |
| JSON data files                | `data/mock/account-types.json`, `data/mock/roles.json`, `data/mock/users.json`                                                                                                                                                                                                                                                                                                                     |
| Purpose                        | Resolve local profiles and seller choices using protected classifications and role assignments.                                                                                                                                                                                                                                                                                                    |
| Current implementation         | Validated JSON fixtures and a typed read-only reference repository. Policy validates the enum, excludes incompatible rows and uses stable classification codes.                                                                                                                                                                                                                                    |
| Planned SQL Server replacement | Prisma readers backed by protected `account_types`, `users`, `roles` and `user_roles`, connected to the approved session and authorization flow.                                                                                                                                                                                                                                                   |
| Repository interface           | `IAccountTypeRepository` and the development provider's injected classified-account reader.                                                                                                                                                                                                                                                                                                        |
| Migration draft                | `0008_account_types_reference_draft.sql`                                                                                                                                                                                                                                                                                                                                                           |
| Replacement status             | `FAKE`                                                                                                                                                                                                                                                                                                                                                                                             |

### Demo catalog fixtures

**Source files**

- `src/infrastructure/persistence/repositories/in-memory/demo-fixtures.ts`
- `src/application/dto/demo.ts`
- `src/domain/entities/demo-item.ts`

| Field                          | Details                                                                                                                                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                                               |
| Purpose                        | Supply deterministic sample catalog rows and a known editable item for the grid.                                                                                                   |
| Current implementation         | TypeScript generates 124 items from hardcoded names, categories and availability values. The demo DTO identifies PF-001 as the editable sample.                                    |
| Planned SQL Server replacement | Read approved product, category and availability data from Prisma repositories backed by SQL Server. Retire the runtime demo fixture source once the catalog workflow is verified. |
| Repository interface           | `IDemoItemReadRepository`. The product repository contract is planned.                                                                                                             |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                                            |
| Replacement status             | `FAKE`                                                                                                                                                                             |

### Demo list and update repositories

**Source files**

- `src/infrastructure/persistence/repositories/generic/in-memory-read-repository.ts`
- `src/infrastructure/persistence/repositories/specialized/in-memory-demo-item-repository.ts`

| Field                          | Details                                                                                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                                                     |
| Purpose                        | Provide grid queries, item lookup and a scoped label update.                                                                                                                             |
| Current implementation         | A generic in-memory reader and specialized demo repositories query and update maps of synthetic items.                                                                                   |
| Planned SQL Server replacement | Use Prisma for bounded search, filtering, count, stable sorting, pagination and transaction-scoped writes in SQL Server. Keep the generic contracts and approved application boundaries. |
| Repository interface           | `IReadRepository`, `IDemoItemReadRepository` and `IDemoItemTransactionRepository`.                                                                                                       |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                                                  |
| Replacement status             | `FAKE`                                                                                                                                                                                   |

### Demo browser snapshot store

**Source files**

- `src/infrastructure/persistence/repositories/in-memory/demo-cookie-store.ts`

| Field                          | Details                                                                                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                 |
| Purpose                        | Keep the editable sample label scoped to its browser.                                                                                                |
| Current implementation         | The store overlays a validated cookie value on a generated snapshot and records confirmed changes in a one-hour cookie.                              |
| Planned SQL Server replacement | Persist authorized product updates through a Prisma repository in the product transaction. Retire the demo cookie store after workflow verification. |
| Repository interface           | `InMemorySnapshotStore<DemoItemSnapshot>` currently backs `IDemoItemTransactionRepository`.                                                          |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                              |
| Replacement status             | `FAKE`                                                                                                                                               |

### Demo Unit of Work and composition

**Source files**

- `src/infrastructure/persistence/unit-of-work/in-memory-unit-of-work.ts`
- `src/server/composition/demo.ts`

| Field                          | Details                                                                                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                            |
| Purpose                        | Test callback transaction boundaries and assemble temporary providers.                                                                                          |
| Current implementation         | The server factory injects in-memory repositories and a snapshot Unit of Work into the demo service.                                                            |
| Planned SQL Server replacement | Bind Prisma repositories and an `IUnitOfWork` implementation to one interactive SQL Server transaction. Preserve constructor injection and callback boundaries. |
| Repository interface           | `IDemoItemReadRepository`, `IDemoItemTransactionRepository` and `IUnitOfWork`.                                                                                  |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                         |
| Replacement status             | `FAKE`                                                                                                                                                          |

### Demo application workflow

**Source files**

- `src/application/services/demo-item-service.ts`
- `src/server/actions/demo.ts`

| Field                          | Details                                                                                                                                                                                            |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                                                               |
| Purpose                        | Read the editable sample and validate and save its label through the application layer.                                                                                                            |
| Current implementation         | The application service lists and looks up demo rows and updates the selected sample inside the injected Unit of Work. A Server Action invokes that workflow.                                      |
| Planned SQL Server replacement | Resolve approved Prisma repositories through the composed catalog service and its authorized write workflow. Preserve service, transaction and dependency injection boundaries during the cutover. |
| Repository interface           | `IDemoItemReadRepository` and `IDemoItemTransactionRepository` behind `IDemoItemService`.                                                                                                          |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                                                            |
| Replacement status             | `FAKE`                                                                                                                                                                                             |

### Demo REST grid

**Source files**

- `src/app/api/v1/demo/items/route.ts`
- `src/app/api/v1/demo/items/response.ts`
- `src/application/validation/demo.ts`

| Field                          | Details                                                                                                                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                                                    |
| Purpose                        | Expose bounded sample data and validate demo-specific query and label inputs.                                                                                                           |
| Current implementation         | The route validates an allowlisted query and returns a page from the synthetic demo service. The same validation module defines the editable sample label schema.                       |
| Planned SQL Server replacement | Connect the approved catalog endpoint and validation to the Prisma-backed catalog service. Preserve grid request and response behavior and retire the demo endpoint after verification. |
| Repository interface           | `IDemoItemReadRepository` via `IDemoItemService.list`.                                                                                                                                  |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                                                 |
| Replacement status             | `FAKE`                                                                                                                                                                                  |

### Demo grid and editor

**Source files**

- `src/app/(public)/demo/page.tsx`
- `src/features/demo/demo-experience.tsx`
- `src/features/demo/demo-label-form.tsx`

| Field                          | Details                                                                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                           |
| Purpose                        | Exercise bounded reads and confirmed writes for a sample record in the browser.                                                                |
| Current implementation         | The page reads the synthetic initial label. The grid fetches demo pages and the editor sends confirmed sample updates through a Server Action. |
| Planned SQL Server replacement | Keep the shared grid and confirmation patterns and bind the catalog UI to the Prisma-backed product API and authorized application actions.    |
| Repository interface           | `IDemoItemReadRepository` and `IDemoItemTransactionRepository` through the demo service entry points.                                          |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                        |
| Replacement status             | `FAKE`                                                                                                                                         |

### Development browser sessions and authorization

**Source files**

- `src/infrastructure/authentication/synthetic-credentials.ts`
- `src/server/composition/authentication.ts`
- `src/server/authorization/staff.ts`
- `src/server/authorization/identity.ts`
- `src/server/authorization/customer.ts`
- `src/app/api/v1/auth/[action]/route.ts`

| Field                          | Details                                                                                                                                                                                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | `data/mock/users.json`, `data/mock/roles.json`, `data/mock/account-types.json`                                                                                                                                                                            |
| Purpose                        | Allow isolated local customer and staff development before live sign-in is available.                                                                                                                                                                     |
| Current implementation         | The 17 classified accounts use their own verified password or OTP, RS256 access tokens and independently rotating session bindings.                                                                                                                       |
| Planned SQL Server replacement | Use verified sessions, active accounts and current role and permission grants from Prisma-backed repositories in SQL Server. Preserve `IAuthenticationService` and server composition. Retire the temporary provider after the live workflow is verified. |
| Repository interface           | `IAuthenticationService` is the current port. User, session and RBAC repository contracts are planned.                                                                                                                                                    |
| Migration draft                | `0008_account_types_reference_draft.sql`. Live session schema design is pending.                                                                                                                                                                          |
| Replacement status             | `FAKE`                                                                                                                                                                                                                                                    |

### Local sign-in and area controls

**Source files**

- `src/app/(auth)/auth/login/page.tsx`
- `src/app/(staff)/layout.tsx`
- `src/app/(staff)/staff/dashboard/page.tsx`
- `src/app/(public)/page.tsx`
- `src/app/(customer)/layout.tsx`
- `src/features/authentication/session-sign-out.tsx`

| Field                          | Details                                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                             |
| Purpose                        | Verify credentials and end or replace local browser sessions.                                                                                                    |
| Current implementation         | The sign-in form verifies a password or one-time code. The current session determines the dashboard. Both areas expose sign-out.                                 |
| Planned SQL Server replacement | Use verified Prisma-backed accounts and permissions for staff display and authenticated navigation, and retire the development-only indicator with the provider. |
| Repository interface           | `IAuthenticationService` via the staff guard. Staff account and authorization repositories are planned.                                                          |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                          |
| Replacement status             | `FAKE`                                                                                                                                                           |

### Customer dashboard

| Field                          | Details                                                                                                                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Module                         | Customer profile and order summaries                                                                                                                                              |
| Source files                   | `src/app/(customer)/customer/dashboard/page.tsx`, `src/infrastructure/persistence/repositories/json/customer-dashboard-repository.ts`, `src/server/composition/orders.ts`         |
| JSON data files                | `data/mock/customers.json`, `data/mock/users.json`, `data/mock/orders.json`, `data/mock/invoices.json`. Order and invoice changes come from the current ignored runtime snapshot. |
| Purpose                        | Exercise read-only access to an owned profile, visible order history and final invoice numbers.                                                                                   |
| Current implementation         | A validated customer account association scopes the JSON read model before fields are projected.                                                                                  |
| Planned SQL Server replacement | A Prisma customer dashboard reader scoped by the current verified account and user-to-customer relationship.                                                                      |
| Repository interface           | `ICustomerDashboardRepository`                                                                                                                                                    |
| Migration draft                | `0008_account_types_reference_draft.sql` and `0007_seller_order_workflow_draft.sql`                                                                                               |
| Replacement status             | `FAKE`                                                                                                                                                                            |

### Demo and repository test fixtures

**Source files**

- `tests/unit/demo-label.test.ts`
- `tests/unit/in-memory-repository.test.ts`
- `tests/integration/demo-api.test.ts`
- `tests/e2e/foundation.spec.ts`

| Field                          | Details                                                                                                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                                                   |
| Purpose                        | Cover grid behavior, repository substitution, confirmed editing and error handling.                                                                                                    |
| Current implementation         | Tests generate or read synthetic rows, inject repository doubles and exercise the demo endpoints in isolated test runs.                                                                |
| Planned SQL Server replacement | Retain isolated fixtures that still cover shared behavior. Replace runtime demo assertions with equivalent approved catalog workflow coverage against an isolated SQL Server instance. |
| Repository interface           | `IReadRepository`, `IDemoItemReadRepository`, `IDemoItemTransactionRepository` and `IDemoItemService`.                                                                                 |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                                                |
| Replacement status             | `FAKE`                                                                                                                                                                                 |

### Unit of Work test fixtures

**Source files**

- `tests/unit/in-memory-unit-of-work.test.ts`

| Field                          | Details                                                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                      |
| Purpose                        | Verify commit and rollback using a sample order total and audit history.                                                                  |
| Current implementation         | Tests stage synthetic order and audit records in an isolated in-memory snapshot store.                                                    |
| Planned SQL Server replacement | Retain isolated rollback tests where useful and verify Prisma transaction behavior separately with approved SQL Server integration tests. |
| Repository interface           | `IUnitOfWork` and test-local order and audit adapters.                                                                                    |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                   |
| Replacement status             | `FAKE`                                                                                                                                    |

### Authentication test identities and doubles

**Source files**

- `tests/unit/local-authentication-gates.test.ts`
- `tests/unit/authentication-contracts.test.ts`
- `tests/unit/jwt-token-service.test.ts`
- `tests/e2e/staff-development.spec.ts`
- `tests/e2e/development-identity.ts`

| Field                          | Details                                                                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                                                                                |
| Purpose                        | Exercise development access, typed login inputs and access-token claims.                                                                                                                                            |
| Current implementation         | Tests use the development account, mock login responses and synthetic user and session IDs. Cryptographic tests generate ephemeral keys.                                                                            |
| Planned SQL Server replacement | Retain isolated login and token test doubles where needed. Verify real staff access with Prisma-backed users and sessions in the approved isolated database, then retire tests tied only to the temporary provider. |
| Repository interface           | `IAuthenticationService`, `ILoginService` and `IJwtTokenService`. Account and session repository contracts are planned.                                                                                             |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                                                                             |
| Replacement status             | `FAKE`                                                                                                                                                                                                              |

### Seller order JSON catalog and transactions

**Source files**

- `src/infrastructure/persistence/repositories/json/order-store.ts`
- `src/infrastructure/persistence/repositories/json/order-repositories.ts`
- `src/infrastructure/persistence/unit-of-work/json-unit-of-work.ts`
- `src/server/composition/orders.ts`

| Field                          | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data files                | `data/mock/customers.json`, `data/mock/products.json`, `data/mock/product-variants.json`, `data/mock/units.json`, `data/mock/product-prices.json`, `data/mock/pricing-policy.json`, `data/mock/inventory-batches.json`, `data/mock/seller-allocations.json`, `data/mock/orders.json`, `data/mock/order-items.json`, `data/mock/order-revisions.json`, `data/mock/order-status-history.json`, `data/mock/order-acceptances.json`, `data/mock/invoices.json`, `data/mock/inventory-movements.json`, `data/mock/audit-logs.json` |
| Purpose                        | Load the synthetic seller catalog and publish complete order and inventory transactions.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Current implementation         | Read-only fixtures supply the initial state. Separate JSON files in each runtime generation hold order, revision, acceptance, inventory, invoice and audit data.                                                                                                                                                                                                                                                                                                                                                              |
| Planned SQL Server replacement | Bind Prisma catalog and order repositories to SQL Server and provide all coordinating repositories with the same interactive transaction client.                                                                                                                                                                                                                                                                                                                                                                              |
| Repository interface           | `IOrderReadRepository`, `IOrderCatalogRepository`, `IOrderTransactionRepository` and `IUnitOfWork`.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Migration draft                | `0007_seller_order_workflow_draft.sql`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Replacement status             | `FAKE`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

### Seller order pricing, workflow and REST endpoints

**Source files**

- `src/application/services/order-pricing-service.ts`
- `src/application/services/order-service.ts`
- `src/server/orders/http.ts`
- `src/app/api/v1/staff/orders/route.ts`
- `src/app/api/v1/staff/orders/options/route.ts`
- `src/app/api/v1/staff/orders/quote/route.ts`
- `src/app/api/v1/staff/orders/[id]/route.ts`
- `src/app/api/v1/staff/orders/[id]/invoice/route.ts`

| Field                          | Details                                                                                                                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data files                | `data/mock/pricing-policy.json`, `data/mock/orders.json`, `data/mock/order-items.json`, `data/mock/order-revisions.json`, `data/mock/order-acceptances.json`, `data/mock/invoices.json` |
| Purpose                        | Use synthetic pricing and catalog data for authorized order workflows.                                                                                                                  |
| Current implementation         | Server use cases validate the request, quote and write through the JSON-backed service and return permission-scoped DTOs.                                                               |
| Planned SQL Server replacement | Retain the use cases and DTO boundaries while swapping in approved Prisma catalog, pricing, inventory and order adapters.                                                               |
| Repository interface           | `IOrderCatalogRepository`, `IOrderReadRepository` and transaction-scoped `IOrderTransactionRepository`.                                                                                 |
| Migration draft                | `0007_seller_order_workflow_draft.sql`                                                                                                                                                  |
| Replacement status             | `FAKE`                                                                                                                                                                                  |

### Seller dashboard, selectors and order pages

**Source files**

- `src/app/(staff)/staff/dashboard/page.tsx`
- `src/app/(staff)/staff/orders/page.tsx`
- `src/app/(staff)/staff/orders/create/page.tsx`
- `src/app/(staff)/staff/orders/[id]/page.tsx`
- `src/app/(staff)/staff/orders/[id]/edit/page.tsx`
- `src/app/(staff)/staff/admin/orders/page.tsx`
- `src/features/orders/orders-grid.tsx`
- `src/features/orders/selectors.tsx`
- `src/features/orders/order-editor.tsx`
- `src/features/orders/order-detail.tsx`
- `src/features/orders/order-api.ts`

| Field                          | Details                                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data files                | `data/mock/customers.json`, `data/mock/products.json`, `data/mock/orders.json`, `data/mock/invoices.json`                                |
| Purpose                        | Present JSON-backed staff data, order progress, invoice snapshots and confirmed actions.                                                 |
| Current implementation         | The staff UI consumes server-authorized DTOs. Product cards use the shared placeholder icon while owner images are pending.              |
| Planned SQL Server replacement | Keep the UI and grid contracts and use the Prisma-backed application services. Replace temporary thumbnails with approved product media. |
| Repository interface           | Server use cases behind `IOrderReadRepository`, `IOrderCatalogRepository` and `IOrderTransactionRepository`.                             |
| Migration draft                | `0007_seller_order_workflow_draft.sql`                                                                                                   |
| Replacement status             | `FAKE`                                                                                                                                   |

### Seller order test data

**Source files**

- `tests/integration/order-workflow.test.ts`
- `tests/e2e/orders.spec.ts`

| Field                          | Details                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data files                | `data/mock/users.json`, `data/mock/customers.json`, `data/mock/products.json`, `data/mock/product-prices.json`, `data/mock/inventory-batches.json`, `data/mock/seller-allocations.json`, `data/mock/order-revisions.json`, `data/mock/order-acceptances.json`, `data/mock/orders.json`, `data/mock/invoices.json` |
| Purpose                        | Verify ownership, pricing, revision acceptance, browser confirmation, inventory and invoice behavior.                                                                                                                                                                                                             |
| Current implementation         | Tests use non-admin seller identities and isolated runtime directories.                                                                                                                                                                                                                                           |
| Planned SQL Server replacement | Keep isolated tests where useful and run the real persistence and concurrency workflow against approved SQL Server fixtures.                                                                                                                                                                                      |
| Repository interface           | Order read, catalog, transaction and Unit of Work ports.                                                                                                                                                                                                                                                          |
| Migration draft                | `0007_seller_order_workflow_draft.sql`                                                                                                                                                                                                                                                                            |
| Replacement status             | `FAKE`                                                                                                                                                                                                                                                                                                            |
