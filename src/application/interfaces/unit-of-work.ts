/**
 * Runs related repository operations as one atomic change.
 * @typeParam TRepositories - Repository set tied to a single transaction attempt.
 */
export interface IUnitOfWork<TRepositories> {
  /**
   * Runs the callback with scoped repositories and publishes its changes on success.
   * @param operation - Work using only scoped dependencies. Implementations may retry it.
   * @returns Callback result from the committed attempt.
   * @remarks Failed attempts are discarded. Keep external side effects outside the callback.
   */
  execute<T>(operation: (repositories: TRepositories) => Promise<T>): Promise<T>;
}
