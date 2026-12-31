import type {
  InventoryReadPage,
  InventoryReadView,
  InventoryJournalRow,
} from "@/application/dto/inventory-read";
import type { GridPage } from "@/types/data-grid";
import type { InventoryReadQuery } from "@/application/validation/inventory-read";

/** Server-derived scope. A null seller ID authorizes all locations; otherwise restrict all detail to that seller. */
export type InventoryReadScope = Readonly<{
  sellerId: number | null;
  costs: boolean;
  adjustments?: boolean;
}>;

/** Read-only bounded inventory projections over the existing batch, allocation and sale movement tables. */
export interface InventoryReader {
  /** Pages the immutable management journal under all-location movement authority. */
  listJournal(
    query: InventoryReadQuery,
    scope: InventoryReadScope,
  ): Promise<GridPage<InventoryJournalRow>>;
  /** Returns the matching authorized page and count at a single eligibility instant. No central balances are inferred. */
  list(
    view: InventoryReadView,
    query: InventoryReadQuery,
    scope: InventoryReadScope,
  ): Promise<InventoryReadPage>;
}
