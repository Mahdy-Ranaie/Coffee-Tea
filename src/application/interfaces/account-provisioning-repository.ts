import type { DirectoryAccount } from "@/domain/entities/account";
import type { AuthorizationSnapshot, IAuthorizationTransaction } from "./authorization-repository";
import type { CatalogCustomer } from "./order-repository";
import type { IAuthenticationTransaction } from "./session-repository";

/** An invitation binds a pending account to its authorizing staff actor and fixed deadline. */
export type AccountInvitation = Readonly<{
  accountId: number;
  issuedBy: number;
  revision: number;
  expiresAt: number;
  /** Allows first activation to make a newly reserved customer record visible to orders. */
  reservedCustomer?: boolean;
}>;

/** Isolated registration and activation challenge purposes. */
export type ProvisioningPurpose = "registration" | "activation";

/** Hash-indexed, single-use verification grant bound to mobile, purpose and invitation revision. */
export type ProvisioningGrant = Readonly<{
  purpose: ProvisioningPurpose;
  mobile: string;
  challengeId: string;
  accountId?: number;
  invitationRevision?: number;
  expiresAt: number;
}>;

/** Repositories bound to one atomic provisioning transaction. */
export interface IProvisioningTransaction {
  /** Supplies current grants, assignments and redacted audit for this transaction. */
  readonly authorization: IAuthorizationTransaction;
  /** Supplies the existing authentication credentials, challenge and session operations. */
  readonly authentication: IAuthenticationTransaction;
  /** Allocates a stable identity above IDs referenced by persisted development orders. */
  insertAccount(account: Omit<DirectoryAccount, "id">): DirectoryAccount;
  /** Replaces a current directory account. */
  saveAccount(account: DirectoryAccount): void;
  /** Returns the current minimum customer directory including preserved business references. */
  customers(): readonly CatalogCustomer[];
  /** Creates a customer with an ID above committed order customer references. */
  insertCustomer(customer: Omit<CatalogCustomer, "id" | "code">): CatalogCustomer;
  /** Updates an already reserved minimum customer record within this transaction. */
  saveCustomer(customer: CatalogCustomer): void;
  /** Resolves the current invitation for a pending account. */
  invitation(accountId: number): AccountInvitation | undefined;
  /** Replaces or deletes the current invitation for an account. */
  setInvitation(accountId: number, invitation?: AccountInvitation): void;
  /** Resolves an opaque verification grant by its hash. */
  grant(hash: string): ProvisioningGrant | undefined;
  /** Inserts a fresh grant indexed only by its hash. */
  saveGrant(hash: string, grant: ProvisioningGrant): void;
  /** Consumes an existing grant. Changes roll back if the surrounding transaction fails. */
  consumeGrant(hash: string): void;
  /** Invalidates all outstanding grants for the account or normalized mobile. */
  clearGrants(accountId: number, mobile: string): void;
  /** Invalidates previous authorization when a new challenge supersedes one workflow. */
  clearWorkflowGrants(mobile: string, purpose: ProvisioningPurpose): void;
}

/** Shared atomic write boundary for account provisioning, credentials, relationships and audit. */
export interface IProvisioningRepository {
  /** Runs serialized work against one view and publishes all changes together when it succeeds. */
  transact<T>(at: number, operation: (tx: IProvisioningTransaction) => Promise<T>): Promise<T>;
}

/** Independent account administration reads from one committed directory snapshot. */
export interface IProvisioningReader {
  /** Returns current directory records and invitation deadlines, optionally for one account. */
  readProvisioningDirectory(invitationAccountId?: number): Promise<{
    authorization: AuthorizationSnapshot;
    invitations: readonly AccountInvitation[];
  }>;
}
