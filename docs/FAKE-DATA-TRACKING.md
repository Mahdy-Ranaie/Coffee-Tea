# Fake data tracking

Record every temporary implementation that creates, generates, reads or manages fake business data. Add this exact TODO text beside the relevant code and use the comment syntax for the file type.

```ts
// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
```

The marker also applies to fixture loaders, in-memory repositories and Unit of Work implementations, simulated services, synthetic responses, temporary UI calculations and dependency injection bindings. Keep standard JSON valid. Register each JSON fixture path here and mark its loader and repository. The inventory includes TypeScript fixtures, JSON seed data and generated test data.

Temporary authentication also carries the exact marker `TODO: Fake Data - Replace with real authentication and SQL Server.`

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

1. Search the complete project for `TODO: Fake Data` and review each hit against this inventory, including registered fixture locations.
2. Replace temporary persistence providers with Prisma repositories backed by SQL Server. Preserve service interfaces and dependency injection contracts. Execute migrations only with explicit owner authorization.
3. Verify the affected business workflows against SQL Server and record the result in the inventory.
4. Remove temporary runtime implementations after verification. Keep isolated synthetic test fixtures where necessary.
5. Remove a TODO marker only after its corresponding replacement has been verified. Update the inventory status as the work progresses.

## Current inventory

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

### Development staff identity and authorization

**Source files**

- `src/infrastructure/authentication/development.ts`
- `src/server/composition/authentication.ts`
- `src/server/authorization/staff.ts`

| Field                          | Details                                                                                                                                                                                                                                                   |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | `data/mock/users.json`                                                                                                                                                                                                                                    |
| Purpose                        | Allow local staff development before live sign-in is available.                                                                                                                                                                                           |
| Current implementation         | Server composition loads Development Super Admin and two seller-only profiles from the JSON fixture. The development flag and environment gate the provider and the launcher binds to loopback.                                                           |
| Planned SQL Server replacement | Use verified sessions, active accounts and current role and permission grants from Prisma-backed repositories in SQL Server. Preserve `IAuthenticationService` and server composition. Retire the temporary provider after the live workflow is verified. |
| Repository interface           | `IAuthenticationService` is the current port. User, session and RBAC repository contracts are planned.                                                                                                                                                    |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                                                                                                                   |
| Replacement status             | `FAKE`                                                                                                                                                                                                                                                    |

### Development staff layout, dashboard and sign-in redirect

**Source files**

- `src/app/(auth)/auth/login/page.tsx`
- `src/app/(staff)/layout.tsx`
- `src/app/(staff)/staff/dashboard/page.tsx`

| Field                          | Details                                                                                                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON data file                 | None                                                                                                                                                                                   |
| Purpose                        | Show the local staff identity and route sign-in to the dashboard while it is active.                                                                                                   |
| Current implementation         | The sign-in page redirects to the dashboard if the shared guard resolves the temporary identity. The staff layout shows the development indicator and the dashboard displays the name. |
| Planned SQL Server replacement | Use verified Prisma-backed accounts and permissions for staff display and authenticated navigation, and retire the development-only indicator with the provider.                       |
| Repository interface           | `IAuthenticationService` via the staff guard. Staff account and authorization repositories are planned.                                                                                |
| Migration draft                | `0001_foundation_no_schema_changes.sql`                                                                                                                                                |
| Replacement status             | `FAKE`                                                                                                                                                                                 |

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

- `tests/unit/development-authentication.test.ts`
- `tests/unit/authentication-contracts.test.ts`
- `tests/unit/jwt-token-service.test.ts`
- `tests/e2e/staff-development.spec.ts`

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
| Current implementation         | The staff UI consumes server-authorized DTOs. Product cards use generated placeholders in `public/mock/orders/`.                         |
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
