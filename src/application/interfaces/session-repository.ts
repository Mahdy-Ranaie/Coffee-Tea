/** Absolute server-side session binding. Token hashes are stored by the repository separately. */
export type SessionRecord = Readonly<{
  id: string;
  accountId: number;
  expiresAt: number;
  revoked: boolean;
}>;

/** OTP purposes are disjoint and each challenge is bound to a normalized mobile identifier. */
export type AuthenticationOtpPurpose = "login" | "recovery";

/** Each credential workflow uses its own challenge key and browser binding. */
export type OtpPurpose = AuthenticationOtpPurpose | "registration" | "activation";

/** Durable verification material for one OTP, with times expressed in epoch milliseconds. */
export type OtpChallenge = Readonly<{
  id: string;
  accountId?: number;
  invitationRevision?: number;
  mobile: string;
  purpose: OtpPurpose;
  digest: string;
  issuedAt: number;
  expiresAt: number;
  attempts: number;
  consumed: boolean;
}>;

/** Single-use, short-lived authorization issued after a recovery OTP has been consumed. */
export type RecoveryGrant = Readonly<{ accountId: number; expiresAt: number }>;

/** Fixed-window counter with separate failure count and lock expiration. */
export type AuthenticationCounter = Readonly<{
  count: number;
  expiresAt: number;
  blockedUntil?: number;
}>;

/** Protected event metadata. No raw credentials, tokens or identifying mobile values belong in it. */
export type AuthenticationAuditEvent = Readonly<{
  kind:
    | "password.login"
    | "otp.issue"
    | "otp.verify"
    | "recovery.verify"
    | "registration.verify"
    | "activation.verify"
    | "password.reset"
    | "password.change"
    | "session.refresh"
    | "session.replay"
    | "session.revoke"
    | "session.logout";
  result: "success" | "failed" | "limited";
  at: number;
  accountId?: number;
  reason?: "invalid" | "expired" | "attempt_limit" | "superseded" | "unavailable";
}>;

/** Transaction adapters may complete an operation synchronously or via persistent I/O. */
export type TransactionResult<T> = T | Promise<T>;

/** Transaction-bound authentication operations. Callers may use the handle only inside execute. */
export interface IAuthenticationTransaction {
  /** Returns the current encoded password hash if one is set for this account. */
  passwordHash(accountId: number): TransactionResult<string | undefined>;
  /** Replaces the current encoded hash. Password recovery pairs this write with revocations. */
  setPasswordHash(accountId: number, hash: string): TransactionResult<void>;
  /** Reads the latest challenge for this mobile and purpose, including consumed challenges. */
  challenge(mobile: string, purpose: OtpPurpose): TransactionResult<OtpChallenge | undefined>;
  /** Upserts the latest challenge, invalidating any previously issued challenge for this key. */
  saveChallenge(challenge: OtpChallenge): TransactionResult<void>;
  /** Looks up the single-use recovery grant by opaque token hash. */
  recovery(hash: string): TransactionResult<RecoveryGrant | undefined>;
  /** Associates a recovery grant with a unique opaque token hash. */
  saveRecovery(hash: string, grant: RecoveryGrant): TransactionResult<void>;
  /** Invalidates all outstanding OTP challenges and recovery grants belonging to this account. */
  clearRecoveryAndChallenges(accountId: number): TransactionResult<void>;
  /** Invalidates all outstanding current challenges for the normalized mobile. */
  clearMobileChallenges(mobile: string): TransactionResult<void>;
  /** Reads a rate limit bucket without revealing the original identifier. */
  counter(key: string): TransactionResult<AuthenticationCounter | undefined>;
  /** Replaces the bucket or deletes it when no value is supplied. */
  saveCounter(key: string, counter?: AuthenticationCounter): TransactionResult<void>;
  /** Returns a server-side session record indexed by its ID. */
  session(id: string): TransactionResult<SessionRecord | undefined>;
  /** Finds the current or a consumed refresh hash and the associated session. */
  refresh(
    hash: string,
  ): TransactionResult<{ session: SessionRecord; consumed: boolean } | undefined>;
  /** Creates a fresh session and its first refresh-token hash. Requires unique keys. */
  createSession(session: SessionRecord, refreshHash: string): TransactionResult<void>;
  /** Atomically consumes the current hash and creates exactly one successor for the same session. */
  rotateRefresh(previousHash: string, successorHash: string): TransactionResult<void>;
  /** Revokes the specified session, including its refresh token family. */
  revokeSession(id: string): TransactionResult<void>;
  /** Revokes every session for the account within the current transaction. */
  revokeAccount(accountId: number): TransactionResult<void>;
  /** Appends a protected, redacted security event as part of the transaction. */
  audit(event: AuthenticationAuditEvent): TransactionResult<void>;
}

/** Atomic boundary for credentials, challenges, refresh rotation, revocation and audit. */
export interface IAuthenticationRepository {
  /** Returns a detached committed session without entering a write boundary. */
  readSession(id: string): Promise<SessionRecord | undefined>;
  /**
   * Runs isolated work and commits it together on success. A thrown error rolls back changes.
   * Implementations serialize competing writes and must preserve consumed hashes until the
   * absolute session expires. SQL adapters can implement these operations through a scoped
   * data transaction with equivalent concurrency guarantees.
   */
  execute<T>(
    at: number,
    operation: (transaction: IAuthenticationTransaction) => Promise<T> | T,
  ): Promise<T>;
}
