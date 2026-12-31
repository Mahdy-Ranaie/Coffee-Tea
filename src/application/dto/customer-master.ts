import type { CustomerStatus } from "@/domain/entities/status";

/** Staff management projection. Account credentials, debt, credit and sales history are excluded. */
export interface CustomerMasterRow {
  id: number;
  code: string;
  name: string;
  businessName: string | null;
  mobile: string | null;
  type: string;
  group: string;
  priceListId: number;
  priceListCode: string;
  statusId: CustomerStatus["id"];
  linked: boolean;
  expectedState: string;
}

/** Existing, bounded group and price-list selections. */
export interface CustomerMasterOption {
  value: string;
  label: string;
}
