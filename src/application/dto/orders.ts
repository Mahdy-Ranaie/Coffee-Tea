import type {
  Discount,
  OrderAcceptance,
  OrderInvoice,
  OrderLineSnapshot,
  OrderRecord,
  OrderRevision,
  OrderStatus,
  OrderStatusEvent,
  OrderTotals,
} from "@/domain/entities/order";
import type { GridRequest } from "@/types/data-grid";

export const orderSorts = [
  "number",
  "customer",
  "seller",
  "status",
  "total",
  "createdAt",
  "updatedAt",
] as const;
export const customerSorts = ["code", "name", "type", "group", "debt"] as const;
export const productSorts = ["name", "sku", "category", "price", "stock"] as const;
export const orderCommands = [
  "accept",
  "submit",
  "confirm",
  "process",
  "ready",
  "complete",
  "cancel",
] as const;

export type OrderSort = (typeof orderSorts)[number];
export type CustomerSort = (typeof customerSorts)[number];
export type ProductSort = (typeof productSorts)[number];
export type OrderCommandName = (typeof orderCommands)[number];
export type OrderFilters = {
  status: OrderStatus;
  seller: string;
  customer: string;
  from: string;
  to: string;
};
export type CustomerFilters = { type: "individual" | "business"; group: string };
export type ProductFilters = { category: string };
export type OrderQuery = GridRequest<OrderSort, OrderFilters>;
export type CustomerQuery = GridRequest<CustomerSort, CustomerFilters>;
export type ProductQuery = GridRequest<ProductSort, ProductFilters>;
export type OrderScope = "mine" | "admin";

export type OrderActor = {
  id: number;
  name: string;
  roles: readonly string[];
  isSuperAdmin: boolean;
};
export type CustomerOption = {
  id: number;
  code: string;
  name: string;
  type: CustomerFilters["type"];
  group: string;
  businessName?: string;
  debt: string;
  creditWarning: boolean;
  offerBps: number;
};
export type UnitOption = {
  id: string;
  label: string;
  baseFactor: number;
  maxDecimals: number;
  price: string;
  priceSource: "fixed" | "list";
};
export type ProductOption = {
  id: number;
  productId: number;
  name: string;
  variantName: string;
  sku: string;
  barcode?: string;
  category: string;
  thumbnail?: string;
  allocatedMilli: string;
  baseUnit: string;
  units: UnitOption[];
};
export type OrderLineInput = {
  variantId: number;
  unitId: string;
  quantity: string;
  discount: Discount;
};
export type OrderDraftInput = {
  customerId: number;
  lines: OrderLineInput[];
  orderDiscount: Discount;
  useCustomerOffer: boolean;
  notes: string;
};
export type OrderCommand = {
  action: OrderCommandName;
  revision: number;
  note: string;
  finalOffer?: Discount;
};
export type OrderQuote = {
  lines: OrderLineSnapshot[];
  totals: OrderTotals;
  shortages: {
    variantId: number;
    sku: string;
    requiredMilli: string;
    availableMilli: string;
    baseUnit: string;
  }[];
};
export type OrderRow = OrderRecord & { accepted: boolean };
export type OrderDetail = {
  order: OrderRecord;
  revision: OrderRevision;
  items: OrderLineSnapshot[];
  acceptance: OrderAcceptance | null;
  history: OrderStatusEvent[];
  invoice: OrderInvoice | null;
  actions: OrderCommandName[];
  canEdit: boolean;
};
export type OrderDashboard = {
  total: number;
  statuses: Record<OrderStatus, number>;
  recent: OrderRow[];
};
export type FilterChoice = { value: string; label: string };
export type OrderFilterOptions = { sellers: FilterChoice[]; customers: FilterChoice[] };
