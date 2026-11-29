export const orderStatuses = [
  "DRAFT",
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "READY",
  "COMPLETED",
  "CANCELLED",
] as const;

/** Persisted lifecycle states from a seller draft through fulfillment, completion or cancellation. */
export type OrderStatus = (typeof orderStatuses)[number];
/** Fixed rial reduction or decimal percentage for a line, order or final offer. */
export type Discount = { kind: "percent" | "fixed"; value: string };

/** Discount combination, caps, taxes, charges and document numbering applied to a revision. */
export type PricingPolicy = {
  orderPrefix: string;
  invoicePrefix: string;
  combination: "stack" | "best";
  sellerDiscountLimitBps: number;
  finalOfferLimitBps: number;
  taxes: { code: string; basisPoints: number }[];
  charges: { code: string; amount: string }[];
};

/** Historical customer details captured when an order revision is priced. */
export type CustomerSnapshot = { id: number; code: string; name: string; priceList: string };

/** Immutable product, unit, pricing and base quantity values captured at quote time. */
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

/** Integer-rial subtotal, applied reductions, taxes, charges and payable amount. */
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

/** Mutable order header, creator identity and pointer to the current revision. */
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

/** Saved customer, note, discount policy and totals for one version of an order. */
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

/** Order line snapshot associated with a specific revision. */
export type OrderItem = OrderLineSnapshot & { orderId: string; revision: number };

/** Seller's recorded customer acceptance for a specific order revision. */
export type OrderAcceptance = {
  orderId: string;
  revision: number;
  actorId: number;
  actorName: string;
  at: string;
  note: string;
};

/** Auditable transition with the actor, note, and both statuses where applicable. */
export type OrderStatusEvent = {
  orderId: string;
  previous: OrderStatus | null;
  next: OrderStatus;
  actorId: number;
  actorName: string;
  at: string;
  note: string;
};

/** Confirmed or final invoice snapshot tied to an order and its saved pricing revision. */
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

/** Received stock batch with expiry, variant and cost per base unit. */
export type InventoryBatch = {
  id: number;
  variantId: number;
  receivedAt: string;
  expiresAt: string | null;
  costPerBaseUnit: string;
};
/** Remaining quantity available to a seller from one inventory batch. */
export type SellerAllocation = {
  id: number;
  sellerId: number;
  batchId: number;
  remainingMilli: string;
};
/** Costed consumption from one allocation, linked to the order that consumed it. */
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
/** Actor-attributed operation tied to the order and revision current at the time. */
export type OrderAudit = {
  orderId: string;
  action: string;
  actorId: number;
  at: string;
  revision: number;
};
