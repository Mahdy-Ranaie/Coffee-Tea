import "server-only";

import type {
  AuthenticationAuditEvent,
  AuthenticationCounter,
  IAuthenticationRepository,
  IAuthenticationTransaction,
  OtpChallenge,
  RecoveryGrant,
  SessionRecord,
} from "@/application/interfaces/session-repository";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Process-local authentication state. Refresh history survives revocation until absolute expiry. */
export type AuthenticationState = {
  passwords: Map<number, string>;
  challenges: Map<string, OtpChallenge>;
  recovery: Map<string, RecoveryGrant>;
  counters: Map<string, AuthenticationCounter>;
  sessions: Map<string, SessionRecord>;
  hashes: Map<string, { sessionId: string; consumed: boolean }>;
  audit: AuthenticationAuditEvent[];
};

/** Binds the transaction port to a private snapshot for one operation. */
export function authenticationTransaction(
  state: AuthenticationState,
  auditLimit: number,
): IAuthenticationTransaction {
  const challengeKey = (mobile: string, purpose: string) => purpose + ":" + mobile;
  const revoke = (id: string) => {
    const session = state.sessions.get(id);
    if (session) state.sessions.set(id, { ...session, revoked: true });
  };
  return {
    passwordHash: (id) => state.passwords.get(id),
    setPasswordHash(id, hash) {
      state.passwords.set(id, hash);
    },
    challenge: (mobile, purpose) => state.challenges.get(challengeKey(mobile, purpose)),
    saveChallenge(challenge) {
      state.challenges.set(challengeKey(challenge.mobile, challenge.purpose), challenge);
    },
    recovery: (hash) => state.recovery.get(hash),
    saveRecovery(hash, grant) {
      if (state.recovery.has(hash)) throw new Error("Duplicate recovery token.");
      state.recovery.set(hash, grant);
    },
    clearRecoveryAndChallenges(id) {
      for (const [key, challenge] of state.challenges) {
        if (challenge.accountId === id) state.challenges.delete(key);
      }
      for (const [key, grant] of state.recovery) {
        if (grant.accountId === id) state.recovery.delete(key);
      }
    },
    clearMobileChallenges(mobile) {
      for (const [key, challenge] of state.challenges) {
        if (challenge.mobile === mobile) state.challenges.delete(key);
      }
    },
    counter: (key) => state.counters.get(key),
    saveCounter(key, counter) {
      if (counter) state.counters.set(key, counter);
      else state.counters.delete(key);
    },
    session: (id) => state.sessions.get(id),
    refresh(hash) {
      const index = state.hashes.get(hash);
      const session = index && state.sessions.get(index.sessionId);
      return index && session ? { session, consumed: index.consumed } : undefined;
    },
    createSession(session, refreshHash) {
      if (state.sessions.has(session.id) || state.hashes.has(refreshHash))
        throw new Error("Duplicate authentication key.");
      state.sessions.set(session.id, session);
      state.hashes.set(refreshHash, { sessionId: session.id, consumed: false });
    },
    rotateRefresh(previousHash, successorHash) {
      const previous = state.hashes.get(previousHash);
      if (!previous || previous.consumed || state.hashes.has(successorHash))
        throw new Error("Refresh rotation preconditions failed.");
      state.hashes.set(previousHash, { ...previous, consumed: true });
      state.hashes.set(successorHash, { ...previous, consumed: false });
    },
    revokeSession: revoke,
    revokeAccount(id) {
      for (const session of state.sessions.values()) {
        if (session.accountId === id) revoke(session.id);
      }
    },
    audit(event) {
      state.audit.push(event);
      if (state.audit.length > auditLimit) state.audit.shift();
    },
  };
}

/** Drops material whose absolute lifetime or fixed rate window is over. */
export function pruneAuthenticationState(state: AuthenticationState, at: number) {
  for (const [key, session] of state.sessions) {
    if (session.expiresAt <= at) state.sessions.delete(key);
  }
  for (const [key, entry] of state.hashes) {
    if (!state.sessions.has(entry.sessionId)) state.hashes.delete(key);
  }
  for (const records of [state.challenges, state.recovery, state.counters]) {
    for (const [key, record] of records) {
      if (record.expiresAt <= at) records.delete(key);
    }
  }
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Serializes operations in one process and publishes the transaction only after success. */
export function createAuthenticationState(): AuthenticationState {
  return {
    passwords: new Map(),
    challenges: new Map(),
    recovery: new Map(),
    counters: new Map(),
    sessions: new Map(),
    hashes: new Map(),
    audit: [],
  };
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Standalone process-memory authentication adapter for isolated tests. */
export class MemoryAuthenticationRepository implements IAuthenticationRepository {
  private state = createAuthenticationState();
  private queued: Promise<unknown> = Promise.resolve();

  constructor(private readonly auditLimit: number) {}

  /** {@inheritDoc application/interfaces/session-repository!IAuthenticationRepository#readSession} */
  async readSession(id: string) {
    return structuredClone(this.state.sessions.get(id));
  }

  /** {@inheritDoc application/interfaces/session-repository!IAuthenticationRepository#execute} */
  execute<T>(at: number, operation: (transaction: IAuthenticationTransaction) => Promise<T> | T) {
    const result = this.queued.then(async () => {
      const draft = structuredClone(this.state);
      pruneAuthenticationState(draft, at);
      const value = await operation(authenticationTransaction(draft, this.auditLimit));
      this.state = structuredClone(draft);
      return value;
    });
    this.queued = result.catch(() => undefined);
    return result;
  }

  /** Returns a detached snapshot for isolated verification or protected diagnostics. */
  auditEvents(): readonly AuthenticationAuditEvent[] {
    return structuredClone(this.state.audit);
  }
}
