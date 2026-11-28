export const orderStatuses = [
  "DRAFT",
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "READY",
  "COMPLETED",
  "CANCELLED",
] as const;

export type OrderStatus = (typeof orderStatuses)[number];
export type Discount = { kind: "percent" | "fixed"; value: string };

export type PricingPolicy = {
  orderPrefix: string;
  invoicePrefix: string;
  combination: "stack" | "best";
  sellerDiscountLimitBps: number;
  finalOfferLimitBps: number;
  taxes: { code: string; basisPoints: number }[];
  charges: { code: string; amount: string }[];
};

export type CustomerSnapshot = { id: number; code: string; name: string; priceList: string };

export type OrderLineSnapshot = {
  productId: number;
  variantId: number;
  productName: string;
  variantName: string;
  sku: string;
  unitId: string;
  unitLabel: string;
  quantity: string;
  quantityMilli: string;
  baseQuantityMilli: string;
  baseFactor: number;
  price: string;
  priceSource: "fixed" | "list";
  discount: Discount;
  gross: string;
  itemDiscount: string;
};

export type OrderTotals = {
  subtotal: string;
  itemDiscount: string;
  orderDiscount: string;
  customerDiscount: string;
  finalDiscount: string;
  discountTotal: string;
  taxTotal: string;
  chargeTotal: string;
  total: string;
  taxes: { code: string; amount: string }[];
  charges: { code: string; amount: string }[];
};

export type OrderRecord = {
  id: string;
  number: string;
  creatorId: number;
  creatorName: string;
  customer: CustomerSnapshot;
  status: OrderStatus;
  revision: number;
  createdAt: string;
  updatedAt: string;
  total: string;
};

export type OrderRevision = {
  orderId: string;
  revision: number;
  customer: CustomerSnapshot;
  createdAt: string;
  notes: string;
  orderDiscount: Discount;
  useCustomerOffer: boolean;
  customerOfferBps: number;
  policy: PricingPolicy;
  totals: OrderTotals;
};

export type OrderItem = OrderLineSnapshot & { orderId: string; revision: number };

export type OrderAcceptance = {
  orderId: string;
  revision: number;
  actorId: number;
  actorName: string;
  at: string;
  note: string;
};

export type OrderStatusEvent = {
  orderId: string;
  previous: OrderStatus | null;
  next: OrderStatus;
  actorId: number;
  actorName: string;
  at: string;
  note: string;
};

export type OrderInvoice = {
  kind: "confirmed" | "final";
  number: string;
  orderId: string;
  orderNumber: string;
  at: string;
  revision: OrderRevision;
  items: OrderLineSnapshot[];
  finalOffer?: Discount;
  totals: OrderTotals;
};

export type InventoryBatch = {
  id: number;
  variantId: number;
  receivedAt: string;
  expiresAt: string | null;
  costPerBaseUnit: string;
};
export type SellerAllocation = {
  id: number;
  sellerId: number;
  batchId: number;
  remainingMilli: string;
};
export type InventoryMovement = {
  orderId: string;
  variantId: number;
  sellerId: number;
  allocationId: number;
  batchId: number;
  quantityMilli: string;
  costPerBaseUnit: string;
  cost: string;
  at: string;
};
export type OrderAudit = {
  orderId: string;
  action: string;
  actorId: number;
  at: string;
  revision: number;
};
