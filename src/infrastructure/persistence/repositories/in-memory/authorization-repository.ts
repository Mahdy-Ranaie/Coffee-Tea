import type {
  AuthorizationSnapshot,
  IAuthorizationReader,
  IAuthorizationTransaction,
  IAuthorizationUnitOfWork,
} from "@/application/interfaces/authorization-repository";

type Draft = { -readonly [Key in keyof AuthorizationSnapshot]: AuthorizationSnapshot[Key] };

/** Replaces a stable record or adds a newly allocated identity. */
function save<Row extends { id: number }>(rows: readonly Row[], value: Row): readonly Row[] {
  const exists = rows.some(({ id }) => id === value.id);
  return exists ? rows.map((row) => (row.id === value.id ? value : row)) : [...rows, value];
}

/** Creates repositories bound to one authorization transaction draft. */
function transaction(draft: Draft): IAuthorizationTransaction {
  return {
    snapshot: () => draft,
    saveRole: (role) => {
      draft.roles = save(draft.roles, role);
    },
    savePermission: (permission) => {
      draft.permissions = save(draft.permissions, permission);
    },
    saveUserRole: (assignment) => {
      draft.userRoles = save(draft.userRoles, assignment);
    },
    saveRolePermission: (assignment) => {
      draft.rolePermissions = save(draft.rolePermissions, assignment);
    },
    saveSuperAdmin: (userId, isSuperAdmin) => {
      draft.accounts = draft.accounts.map((account) =>
        account.id === userId ? { ...account, isSuperAdmin } : account,
      );
    },
    appendAudit: (event) => {
      draft.audit = [...draft.audit, { ...event, id: (draft.audit.at(-1)?.id ?? 0) + 1 }];
    },
  };
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Serializes local grant mutations and publishes a detached snapshot only after successful work. */
export class MemoryAuthorizationRepository
  implements IAuthorizationReader, IAuthorizationUnitOfWork
{
  private state: AuthorizationSnapshot;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(initial: AuthorizationSnapshot) {
    this.state = structuredClone(initial);
  }

  /** {@inheritDoc application/interfaces/authorization-repository!IAuthorizationReader#read} */
  async read() {
    return structuredClone(this.state);
  }

  /** {@inheritDoc application/interfaces/unit-of-work!IUnitOfWork#execute} */
  execute<T>(operation: (repositories: IAuthorizationTransaction) => Promise<T>): Promise<T> {
    return this.withStableRead(async () => {
      const draft: Draft = structuredClone(this.state);
      const result = await operation(transaction(draft));
      this.state = structuredClone(draft);
      return result;
    });
  }

  /**
   * Runs a business write against stable current grants until its transaction finishes.
   * The callback may read the committed snapshot and must not open another grant transaction.
   */
  withStableRead<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => undefined);
    return result;
  }
}
