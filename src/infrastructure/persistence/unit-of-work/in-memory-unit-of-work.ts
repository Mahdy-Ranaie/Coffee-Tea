/**
 * Provides atomic execution over staged repository snapshots.
 * @module persistence
 */

import "server-only";

import type { IUnitOfWork } from "@/application/interfaces/unit-of-work";

/** Persistence boundary for an isolated draft snapshot. */
export interface InMemorySnapshotStore<TState> {
  /** Reads the current committed state, which the Unit of Work clones before editing. */
  read(): Promise<TState>;
  /** Publishes a complete detached snapshot after the callback succeeds. */
  commit(snapshot: TState): Promise<void>;
}

/** Signals overlapping use of a Unit of Work that already owns an active draft. */
export class UnitOfWorkInProgressError extends Error {
  constructor() {
    super("This Unit of Work already has an active transaction.");
    this.name = "UnitOfWorkInProgressError";
  }
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/**
 * Isolates transaction mutations in a clone and publishes a second detached copy on success.
 * @serviceId repository-unit-of-work
 */
export class InMemoryUnitOfWork<TState, TRepositories> implements IUnitOfWork<TRepositories> {
  private active = false;

  constructor(
    private readonly store: InMemorySnapshotStore<TState>,
    private readonly createRepositories: (draft: TState) => TRepositories,
  ) {}

  /**
   * Publishes detached transaction changes on success. Callback rejection leaves the original snapshot intact.
   * @throws UnitOfWorkInProgressError if called again before this instance settles.
   */
  async execute<T>(operation: (repositories: TRepositories) => Promise<T>): Promise<T> {
    if (this.active) throw new UnitOfWorkInProgressError();
    this.active = true;
    try {
      const draft = structuredClone(await this.store.read());
      const result = await operation(this.createRepositories(draft));
      // Publish a detached snapshot so a retained repository cannot modify committed state.
      await this.store.commit(structuredClone(draft));
      return result;
    } finally {
      this.active = false;
    }
  }
}
