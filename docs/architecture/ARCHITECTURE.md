# Product Flow architecture

Account classification belongs to the application policy layer. The enum supplies stable codes and the read-only reference port supplies storage identifiers. User and role associations resolve against that data before protected services receive a principal. The root layout also resolves the locale, display mode and content color independently and maps them to centralized semantic CSS variables.

The initial foundation placed demo orchestration, cookie persistence and query logic in server modules. The refactor moves the demo’s decisions and interfaces into the application layer and binds the implementation at the server composition root. The existing routes, grid contract and confirmed label edit continue to run against synthetic data.

| Location                                    | Responsibility                                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| `src/app`, `src/components`, `src/features` | Next.js entry points, HTTP responses, localized UI and interaction                 |
| `src/domain`                                | Persistence-independent entities and errors                                        |
| `src/application`                           | Use cases, interfaces, DTOs and validation                                         |
| `src/infrastructure`                        | In-memory persistence, the Next.js demo cookie adapter and the JOSE implementation |
| `src/server`                                | Trusted actions, configuration and dependency composition                          |

The REST route, Server Component and Server Action resolve the demo service through the same server-only factory. The application depends on interfaces and domain types. Infrastructure implements the interfaces, and the domain imports no framework or persistence code. Client features use shared DTOs and validation, and invoke Server Actions through the framework boundary.

## SOLID and Clean Code

| Principle             | Application in the foundation                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| Single responsibility | Validation, workflow, query behavior, persistence and HTTP translation have dedicated modules.           |
| Open/closed           | A new read adapter or transaction store can implement the existing ports and be selected at composition. |
| Liskov substitution   | Substitutes preserve typed queries, stable ordering, pagination and the null contract for missing reads. |
| Interface segregation | Queries use read ports, while the demo transaction exposes only sample lookup and label update.          |
| Dependency inversion  | The application service receives repository and Unit of Work interfaces through its constructor.         |

Keep functions focused, names explicit and TypeScript types narrow. Share schemas and query behavior when their invariants match. Add specialized ports when a use case needs stronger semantics. Add by milestone and exercise the architecture through the existing application entry points.

## Status

Milestone 01 implements the synthetic demo and an isolated RS256 token adapter. Milestone 03 owns login, account management, session persistence and authorization. SQL Server and Prisma remain the future persistence stack. The comment-only milestone draft tracks schema status under the execution freeze.

- [Dependency injection](DEPENDENCY-INJECTION.md)
- [Repositories and Unit of Work](REPOSITORY-AND-UNIT-OF-WORK.md)
- [Authentication and JWT](AUTHENTICATION-AND-JWT.md)
- [Dynamic authorization](AUTHORIZATION.md)
- [Account provisioning and lifecycle](ACCOUNT-PROVISIONING.md)
