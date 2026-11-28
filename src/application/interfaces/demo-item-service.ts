import type { DemoLabelUpdate, DemoQuery } from "@/application/dto/demo";
import type { DemoItem } from "@/domain/entities/demo-item";
import type { ApiResult } from "@/types/api";
import type { GridPage } from "@/types/data-grid";

export interface IDemoItemService {
  list(query: DemoQuery): Promise<GridPage<DemoItem>>;
  getSampleLabel(): Promise<string>;
  updateSampleLabel(input: unknown): Promise<ApiResult<DemoLabelUpdate>>;
}
