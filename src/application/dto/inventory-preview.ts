import type { z } from "zod";
import type {
  inventoryPreviewCommands,
  inventoryPreviewQueries,
  inventoryMovementKinds,
} from "@/application/validation/inventory-preview";
import type { CatalogLookupOption, CatalogManagementResult } from "./catalog-management";
import type { GridPage } from "@/types/data-grid";

/** Proposed supplier metadata. The current database has no Supplier entity. */
export type SupplierPreviewRow = {
  id: number;
  revision: number;
  code: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
};
/** Frozen Batch fields, with exact cost preserved as a decimal string. */
export type InventoryBatch = {
  id: number;
  variantId: number;
  receivedAt: string;
  expiresAt: string | null;
  costPerBaseUnit: string;
};
/** Batch projection with preview-only supplier provenance and business number. */
export type InventoryBatchRow = InventoryBatch & {
  batchNumber: string;
  supplierId: number | null;
  supplier: string;
  variant: string;
  sku: string;
};
/** Stable seller allocation identity and derived DECIMAL-compatible quantity. */
export type InventoryAllocation = {
  id: number;
  sellerId: number;
  batchId: number;
  remaining: string;
  version: string;
};
/** Stock derived from journal postings for a batch at central or one seller location. */
export type InventoryStockRow = {
  id: number;
  batchId: number;
  variantId: number;
  sellerId: number | null;
  variant: string;
  sku: string;
  batchNumber: string;
  seller: string | null;
  remaining: string;
  receivedAt: string;
  expiresAt: string | null;
  eligible: boolean;
  baseUnit: string;
};
/** Seller allocation display with its current FIFO eligibility. */
export type InventoryAllocationRow = Omit<InventoryStockRow, "sellerId" | "seller"> &
  InventoryAllocation & { seller: string };
/** Allowed fixture journals. Non-sale kinds have no current SQL Movement mapping. */
export type InventoryMovementKind = (typeof inventoryMovementKinds)[number];
/** Signed posting and immutable metadata from one preview stock transaction. */
export type InventoryMovementRow = {
  id: number;
  transactionId: number;
  batchId: number;
  variantId: number;
  sellerId: number | null;
  allocationId: number | null;
  orderId: number | null;
  direction: "in" | "out";
  quantity: string;
  unitCost: string;
  cost: string;
  reason: string;
  kind: InventoryMovementKind;
  occurredAt: string;
  actorId: number;
  variant: string;
  sku: string;
  batchNumber: string;
  seller: string | null;
};
/** Inventory and supplier preview grids. */
export type InventoryPreviewView = keyof typeof inventoryPreviewQueries;
/** Correlates each query to its row projection. */
export type InventoryPreviewRows = {
  suppliers: SupplierPreviewRow;
  stock: InventoryStockRow;
  batches: InventoryBatchRow;
  allocations: InventoryAllocationRow;
  movements: InventoryMovementRow;
};
/** Supported fixture write commands. */
export type InventoryPreviewCommand = keyof typeof inventoryPreviewCommands;
/** Typed wire shape before command normalization. */
export type InventoryPreviewInput<K extends InventoryPreviewCommand> = z.input<
  (typeof inventoryPreviewCommands)[K]
>;
/** Bounded preview grid parameters. */
export type InventoryPreviewQuery<K extends InventoryPreviewView> = z.input<
  (typeof inventoryPreviewQueries)[K]
>;
/** Lookup kinds restricted to inventory preview data. */
export type InventoryPreviewLookup = "suppliers" | "sellers" | "batches";

/** Tab-local fixture boundary for future authorized inventory and supplier integration. */
export interface InventoryPreviewAdapter {
  /** Reads the requested row slice with exact filtered counts and cancellation. */
  list<K extends InventoryPreviewView>(
    view: K,
    input: InventoryPreviewQuery<K>,
    signal?: AbortSignal,
  ): Promise<CatalogManagementResult<GridPage<InventoryPreviewRows[K]>>>;
  /** Searches bounded local references. Archived suppliers are excluded from new stock entries. */
  lookup(
    kind: InventoryPreviewLookup,
    search: string,
    page?: number,
    signal?: AbortSignal,
  ): Promise<CatalogManagementResult<GridPage<CatalogLookupOption>>>;
  /** Gets the optimistic journal revision for new stock commands. */
  revision(): number;
  /** Validates and stages the complete journal transaction before changing any fixture state. */
  execute<K extends InventoryPreviewCommand>(
    op: K,
    input: InventoryPreviewInput<K>,
  ): CatalogManagementResult<{ id: number }>;
}
