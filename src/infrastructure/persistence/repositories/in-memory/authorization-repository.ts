import type {
  AuthorizationSnapshot,
  IAuthorizationReader,
  IAuthorizationTransaction,
  IAuthorizationUnitOfWork,
} from "@/application/interfaces/authorization-repository";
import type {
  AccountInvitation,
  IProvisioningReader,
  IProvisioningRepository,
  IProvisioningTransaction,
  ProvisioningGrant,
} from "@/application/interfaces/account-provisioning-repository";
import type { CatalogCustomer } from "@/application/interfaces/order-repository";
import type { IAuthenticationRepository } from "@/application/interfaces/session-repository";
import { normalizeAuthenticationMobile } from "@/application/validation/authentication";
import {
  authenticationTransaction,
  createAuthenticationState,
  pruneAuthenticationState,
} from "@/infrastructure/authentication/memory-authentication-repository";

type Draft = { -readonly [Key in keyof AuthorizationSnapshot]: AuthorizationSnapshot[Key] };

/** Mutable process state published as one committed value after an isolated operation. */
type DirectoryState = {
  authorization: Draft;
  authentication: ReturnType<typeof createAuthenticationState>;
  customers: readonly CatalogCustomer[];
  customerSequence: number;
  accountSequence: number;
  invitations: Map<number, AccountInvitation>;
  grants: Map<string, ProvisioningGrant>;
};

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
  implements
    IAuthorizationReader,
    IAuthorizationUnitOfWork,
    IProvisioningRepository,
    IProvisioningReader
{
  private state: DirectoryState;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    initial: AuthorizationSnapshot,
    customers: readonly CatalogCustomer[] = [],
    historicalIds = { account: 0, customer: 0 },
    private readonly authenticationAuditLimit = 1000,
  ) {
    const normalized = initial.accounts.map(({ mobile }) => normalizeAuthenticationMobile(mobile));
    if (new Set(normalized).size !== normalized.length)
      throw new Error("The account directory contains duplicate normalized mobiles.");
    this.state = {
      authorization: structuredClone(initial),
      authentication: createAuthenticationState(),
      customers: structuredClone(customers),
      customerSequence: customers.reduce(
        (max, row) => Math.max(max, row.id),
        historicalIds.customer,
      ),
      accountSequence: initial.accounts.reduce(
        (max, row) => Math.max(max, row.id),
        historicalIds.account,
      ),
      invitations: new Map(),
      grants: new Map(),
    };
  }

  /** Exposes the UC-006 credential port over the same serialized publication boundary. */
  readonly authentication: IAuthenticationRepository = {
    readSession: async (id) => structuredClone(this.state.authentication.sessions.get(id)),
    execute: (at, operation) =>
      this.withStableRead(async () => {
        const authentication = structuredClone(this.state.authentication);
        pruneAuthenticationState(authentication, at);
        const result = await operation(
          authenticationTransaction(authentication, this.authenticationAuditLimit),
        );
        this.state = { ...this.state, authentication: structuredClone(authentication) };
        return result;
      }),
  };

  /** {@inheritDoc application/interfaces/authorization-repository!IAuthorizationReader#read} */
  async read(): Promise<AuthorizationSnapshot> {
    return structuredClone(this.state.authorization);
  }

  /** Returns customer records from the same committed directory used for provisioning. */
  async readCustomers() {
    return structuredClone([...this.state.customers]);
  }

  /** {@inheritDoc application/interfaces/account-provisioning-repository!IProvisioningReader#readProvisioningDirectory} */
  async readProvisioningDirectory(): ReturnType<IProvisioningReader["readProvisioningDirectory"]> {
    return structuredClone({
      authorization: this.state.authorization,
      invitations: [...this.state.invitations.values()],
    });
  }

  /** {@inheritDoc application/interfaces/unit-of-work!IUnitOfWork#execute} */
  execute<T>(operation: (repositories: IAuthorizationTransaction) => Promise<T>): Promise<T> {
    return this.withStableRead(async () => {
      const draft = structuredClone(this.state.authorization);
      const result = await operation(transaction(draft));
      this.state = { ...this.state, authorization: structuredClone(draft) };
      return result;
    });
  }

  /** {@inheritDoc application/interfaces/account-provisioning-repository!IProvisioningRepository#transact} */
  transact<T>(at: number, operation: (tx: IProvisioningTransaction) => Promise<T>): Promise<T> {
    return this.withStableRead(async () => {
      const draft = structuredClone(this.state);
      pruneAuthenticationState(draft.authentication, at);
      for (const [key, grant] of draft.grants) {
        if (grant.expiresAt <= at) draft.grants.delete(key);
      }
      const result = await operation(this.provisioningTransaction(draft));
      this.state = structuredClone(draft);
      return result;
    });
  }

  /** Binds provisioning, authentication and authorization operations to the same private draft. */
  private provisioningTransaction(draft: DirectoryState): IProvisioningTransaction {
    return {
      authorization: transaction(draft.authorization),
      authentication: authenticationTransaction(
        draft.authentication,
        this.authenticationAuditLimit,
      ),
      insertAccount: (data) => {
        if (
          draft.authorization.accounts.some(
            ({ mobile }) =>
              normalizeAuthenticationMobile(mobile) === normalizeAuthenticationMobile(data.mobile),
          ) ||
          (data.customerId !== undefined &&
            draft.authorization.accounts.some(({ customerId }) => customerId === data.customerId))
        )
          throw new Error("Duplicate account directory identity.");
        const id = ++draft.accountSequence;
        if (!Number.isSafeInteger(id)) throw new Error("Account identifiers exhausted.");
        const account = { ...data, id };
        draft.authorization.accounts = save(draft.authorization.accounts, account);
        return account;
      },
      saveAccount: (account) => {
        const prior = draft.authorization.accounts.find(({ id }) => id === account.id);
        if (
          !prior ||
          ["mobile", "accountTypeId", "customerId", "origin", "isSuperAdmin"].some(
            (field) => prior[field as keyof typeof prior] !== account[field as keyof typeof prior],
          )
        )
          throw new Error("The account identity is protected.");
        draft.authorization.accounts = save(draft.authorization.accounts, account);
      },
      customers: () => draft.customers,
      insertCustomer: (data) => {
        if (
          draft.customers.some(
            ({ mobile }) =>
              normalizeAuthenticationMobile(mobile) === normalizeAuthenticationMobile(data.mobile),
          )
        )
          throw new Error("Duplicate customer directory identity.");
        const id = ++draft.customerSequence;
        if (!Number.isSafeInteger(id)) throw new Error("Customer identifiers exhausted.");
        const customer = { ...data, id, code: "C-LOCAL-" + id };
        draft.customers = save(draft.customers, customer);
        return customer;
      },
      saveCustomer: (customer) => {
        draft.customers = save(draft.customers, customer);
      },
      invitation: (id) => draft.invitations.get(id),
      setInvitation: (id, invitation) => {
        if (invitation) draft.invitations.set(id, invitation);
        else draft.invitations.delete(id);
      },
      grant: (hash) => draft.grants.get(hash),
      saveGrant: (hash, grant) => {
        if (draft.grants.has(hash)) throw new Error("Duplicate verification credential.");
        draft.grants.set(hash, grant);
      },
      consumeGrant: (hash) => {
        draft.grants.delete(hash);
      },
      clearGrants: (id, mobile) => {
        for (const [hash, grant] of draft.grants) {
          if (grant.accountId === id || grant.mobile === mobile) draft.grants.delete(hash);
        }
      },
      clearWorkflowGrants: (mobile, purpose) => {
        for (const [hash, grant] of draft.grants) {
          if (grant.mobile === mobile && grant.purpose === purpose) draft.grants.delete(hash);
        }
      },
    };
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
