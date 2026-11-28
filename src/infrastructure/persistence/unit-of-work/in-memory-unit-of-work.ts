import "server-only";

import type { IUnitOfWork } from "@/application/interfaces/unit-of-work";

export interface InMemorySnapshotStore<TState> {
  read(): Promise<TState>;
  commit(snapshot: TState): Promise<void>;
}

export class UnitOfWorkInProgressError extends Error {
  constructor() {
    super("This Unit of Work already has an active transaction.");
    this.name = "UnitOfWorkInProgressError";
  }
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export class InMemoryUnitOfWork<TState, TRepositories> implements IUnitOfWork<TRepositories> {
  private active = false;

  constructor(
    private readonly store: InMemorySnapshotStore<TState>,
    private readonly createRepositories: (draft: TState) => TRepositories,
  ) {}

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
