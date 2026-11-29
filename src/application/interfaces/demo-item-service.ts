import type { DemoLabelUpdate, DemoQuery } from "@/application/dto/demo";
import type { DemoItem } from "@/domain/entities/demo-item";
import type { ApiResult } from "@/types/api";
import type { GridPage } from "@/types/data-grid";

/** Application boundary for browsing the demo catalog and editing its sample label. */
export interface IDemoItemService {
  /** Returns the requested filtered page with a count before pagination. */
  list(query: DemoQuery): Promise<GridPage<DemoItem>>;
  /**
   * Returns the current label of the editable sample.
   * @throws DemoItemNotFoundError if the sample is absent.
   */
  getSampleLabel(): Promise<string>;
  /**
   * Validates the label and applies it within a Unit of Work.
   * @param input - Untrusted label update input.
   * @returns The saved label or a structured validation error.
   * @throws DemoItemNotFoundError if the editable sample is absent or has changed identity.
   */
  updateSampleLabel(input: unknown): Promise<ApiResult<DemoLabelUpdate>>;
}
