/** Prisma raw-query surface on an active Guarded Writer transaction client. */
export interface GuardedTransaction {
  /** Executes a fixed tagged query with bound values on the current transaction. */
  $queryRaw(strings: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
}
