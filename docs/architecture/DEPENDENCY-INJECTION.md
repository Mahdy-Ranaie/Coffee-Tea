# Dependency injection

The development authentication composition injects a classified-account reader into the regular credential and session services. The JSON implementation loads user and role seeds and validates the locally generated Argon2id hash mapping during composition. The shared process store owns credentials, sessions, current grants and Super Admin flags. The classification service takes an `IAccountTypeRepository`. Keep the reference port read-only so ordinary account and role workflows cannot mutate system classifications.

Server composition lives in `src/server/composition`. Keep application dependencies explicit in constructors, type them against ports, and assemble them with TypeScript factories. The demo service takes an item read repository and a Unit of Work. Its factory binds both to the same request-scoped snapshot store. Tests can substitute that store or supply isolated repository and Unit of Work doubles directly.

| Lifetime                      | Examples and scope                                                                                                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Process-wide                  | Frozen synthetic fixture values and stateless query helpers are safe to share.                                                                                                     |
| Request                       | Each entry point creates a demo service and cookie store binding. The current browser’s cookie is read during the operation.                                                       |
| Transaction                   | Each Unit of Work call creates new repository instances around one writable draft. Their work is confined to the callback.                                                         |
| Authentication initialization | `createJwtTokenService` validates settings and loads an immutable key set when called. Milestone 03 can retain the initialized service server-side and replace it on key rotation. |

Server Components resolve services from composition or read presentation preferences through the server-only preferences provider. Client Components import browser-safe DTOs, schemas and Server Action references. Keep request data and mutable transactional state out of singletons.

Native TypeScript composition covers the current dependency graph. Application tests replace ports without starting Next.js, and integration tests exercise the real composition against a substituted snapshot store.

The authentication factory selects the local development provider or an anonymous provider from server configuration. React request caching shares verified identity within a Server Component render. Guards and protected REST handlers read current RBAC data for each protected operation. The process-level authorization repository supplies transaction-scoped mutation adapters and committed read snapshots. [Dynamic authorization](AUTHORIZATION.md)

UC-005 composes onboarding, account administration, and account projections with typed verification, cryptography, directory, and transaction dependencies. The shared memory adapter supplies the existing UC-006 credential port and the UC-007 authorization port. The order composition reads current customer records through the shared directory during approved development. [Account provisioning](ACCOUNT-PROVISIONING.md)
