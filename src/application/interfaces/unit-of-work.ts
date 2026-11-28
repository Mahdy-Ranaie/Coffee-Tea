export interface IUnitOfWork<TRepositories> {
  execute<T>(operation: (repositories: TRepositories) => Promise<T>): Promise<T>;
}
