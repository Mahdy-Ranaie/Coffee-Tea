import type { GridPage } from "@/types/data-grid";

/** Read-only Inventory collections exposed by trusted endpoints. */
export const inventoryReadViews = ["stock", "batches", "allocations", "movements"] as const;
/** Stable collection discriminator for Inventory reads. */
export type InventoryReadView = (typeof inventoryReadViews)[number];

/** Exact decimal strings preserve persisted quantity and cost precision. Unknown central/provenance values are null. */
export type InventoryReadRow = {
  id: number;
  variantId: number;
  sku: string;
  variant: string;
  baseUnit: string;
  physical?: string;
  balanceVersion?: string | null;
  maxDecimals?: number;
  eligible?: string;
  centralPhysical?: string | null;
  centralEligible?: string | null;
  shopPhysical?: string | null;
  shopEligible?: string | null;
  shopAvailable?: boolean | null;
  recordedShopHasEligibleStock?: boolean;
  batchId?: number;
  batchNumber?: string | null;
  supplierId?: number | null;
  purchaseDate?: string | null;
  receivedAt?: string;
  expiresAt?: string | null;
  sellerId?: number | null;
  seller?: string;
  orderId?: number;
  quantity?: string;
  occurredAt?: string;
  unitCost?: string;
  cost?: string;
};

/** Page scope identifies the authorized location basis without exposing other seller balances. */
export type InventoryReadPage = GridPage<InventoryReadRow> & {
  scope: "all" | "own";
  centralStatus: "unreconciled" | "reconciled";
  openingAvailable?: boolean;
};

/** Management opening and correction posting projection, distinct from order sale movements. */
export type InventoryJournalRow = InventoryReadRow & {
  operationId: number;
  kind: string;
  adjustment?: string | null;
  direction: string;
  evidence: string;
  countedOn: string | null;
};
