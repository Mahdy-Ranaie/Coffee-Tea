import type { demoSample, DemoLabelUpdate, DemoQuery } from "@/application/dto/demo";
import type { IReadRepository, IUpdateRepository } from "@/application/interfaces/repository";
import type { DemoItem } from "@/domain/entities/demo-item";

/** Demo catalog queries over the current committed snapshot. */
export interface IDemoItemReadRepository extends IReadRepository<DemoItem, number, DemoQuery> {
  /** Looks up the exact catalog code and returns null if it is absent. */
  findByCode(code: string): Promise<DemoItem | null>;
}

/** Limits transaction writes to the editable sample label. */
export interface IDemoItemTransactionRepository
  extends
    Pick<IDemoItemReadRepository, "findByCode">,
    IUpdateRepository<DemoItem, typeof demoSample.id, DemoLabelUpdate> {}

/** Repository set passed to a demo transaction callback. */
export type DemoTransactionRepositories = { items: IDemoItemTransactionRepository };
