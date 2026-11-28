import type { demoSample, DemoLabelUpdate, DemoQuery } from "@/application/dto/demo";
import type { IReadRepository, IUpdateRepository } from "@/application/interfaces/repository";
import type { DemoItem } from "@/domain/entities/demo-item";

export interface IDemoItemReadRepository extends IReadRepository<DemoItem, number, DemoQuery> {
  findByCode(code: string): Promise<DemoItem | null>;
}

export interface IDemoItemTransactionRepository
  extends
    Pick<IDemoItemReadRepository, "findByCode">,
    IUpdateRepository<DemoItem, typeof demoSample.id, DemoLabelUpdate> {}

export type DemoTransactionRepositories = { items: IDemoItemTransactionRepository };
