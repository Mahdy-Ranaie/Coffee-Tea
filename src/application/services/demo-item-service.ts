/**
 * Provides synthetic catalog queries and browser-scoped label editing.
 * @module demo
 */

import { demoSample, type DemoLabelUpdate, type DemoQuery } from "@/application/dto/demo";
import type {
  DemoTransactionRepositories,
  IDemoItemReadRepository,
} from "@/application/interfaces/demo-item-repository";
import type { IDemoItemService } from "@/application/interfaces/demo-item-service";
import type { IUnitOfWork } from "@/application/interfaces/unit-of-work";
import { demoLabelSchema } from "@/application/validation/demo";
import { validationFields } from "@/application/validation/errors";
import { DemoItemNotFoundError } from "@/domain/errors/demo-item-not-found";
import type { ApiResult } from "@/types/api";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/**
 * Coordinates validated demo catalog requests with read and transactional repository ports.
 * @serviceId demo-catalog
 */
export class DemoItemService implements IDemoItemService {
  constructor(
    private readonly reader: IDemoItemReadRepository,
    private readonly unitOfWork: IUnitOfWork<DemoTransactionRepositories>,
  ) {}

  /** {@inheritDoc application/interfaces/demo-item-service!IDemoItemService#list} */
  list(query: DemoQuery) {
    return this.reader.findMany(query);
  }

  /** {@inheritDoc application/interfaces/demo-item-service!IDemoItemService#getSampleLabel} */
  async getSampleLabel() {
    const sample = await this.reader.findByCode(demoSample.code);
    if (!sample) throw new DemoItemNotFoundError();
    return sample.name;
  }

  /** {@inheritDoc application/interfaces/demo-item-service!IDemoItemService#updateSampleLabel} */
  async updateSampleLabel(input: unknown): Promise<ApiResult<DemoLabelUpdate>> {
    const result = demoLabelSchema.safeParse(input);
    if (!result.success) {
      return {
        ok: false,
        error: { code: "INVALID_INPUT", fields: validationFields(result.error) },
      };
    }

    const saved = await this.unitOfWork.execute(async ({ items }) => {
      const sample = await items.findByCode(demoSample.code);
      if (sample?.id !== demoSample.id) throw new DemoItemNotFoundError();
      return items.update(sample.id, result.data);
    });
    return { ok: true, data: { label: saved.name } };
  }
}
