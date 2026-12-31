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
import type { AccountType } from "@/domain/entities/account";
import type { AuthorizationAction } from "@/application/services/authorization-actions";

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

/** Allowlisted staff order grid sort fields. */
export type OrderSort = (typeof orderSorts)[number];
/** Allowlisted customer selector sort fields. */
export type CustomerSort = (typeof customerSorts)[number];
/** Allowlisted SKU selector sort fields. */
export type ProductSort = (typeof productSorts)[number];
/** Command names accepted by the order workflow. */
export type OrderCommandName = (typeof orderCommands)[number];
/** Order-grid filters, including inclusive Jalali creation date bounds and seller and customer IDs. */
export type OrderFilters = {
  status: OrderStatus;
  seller: string;
  customer: string;
  from: string;
  to: string;
};
/** Supported customer type and group filters for selection. */
export type CustomerFilters = { type: "individual" | "business"; group: string };
/** Supported category filter for the sellable SKU list. */
export type ProductFilters = { category: string };
/** Validated staff order list request, including sorting and pagination. */
export type OrderQuery = GridRequest<OrderSort, OrderFilters>;
/** Validated customer selector grid request. */
export type CustomerQuery = GridRequest<CustomerSort, CustomerFilters>;
/** Validated product selector grid request. */
export type ProductQuery = GridRequest<ProductSort, ProductFilters>;
/** Requested order list visibility, subject to server authorization. */
export type OrderScope = "mine" | "admin";

/** Verified staff principal and current executable actions supplied by server authorization. */
export type OrderActor = {
  id: number;
  name: string;
  accountType: AccountType;
  isActive: boolean;
  actions: ReadonlySet<AuthorizationAction>;
};
/** Active customer choice with pricing context and a derived credit warning. */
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
/** Priced sale unit with precision and base inventory conversion. */
export type UnitOption = {
  id: string;
  label: string;
  baseFactor: number;
  maxDecimals: number;
  price: string;
  priceSource: "fixed" | "list";
};
/** Selectable active SKU with priced units and seller availability in base-unit thousandths. */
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
/** Requested SKU, sale unit, quantity and line discount. */
export type OrderLineInput = {
  variantId: number;
  unitId: string;
  quantity: string;
  discount: Discount;
};
/** Validated customer selection, order notes, lines and discount choices used to create a revision. */
export type OrderDraftInput = {
  customerId: number;
  lines: OrderLineInput[];
  orderDiscount: Discount;
  useCustomerOffer: boolean;
  notes: string;
};
/** Requested workflow action with a revision check and any applicable note or final offer. */
export type OrderCommand = {
  action: OrderCommandName;
  revision: number;
  note: string;
  finalOffer?: Discount;
};
/** Required and available seller allocations in thousandths of the variant's base unit. */
export type OrderStockShortage = {
  variantId: number;
  sku: string;
  requiredMilli: string;
  availableMilli: string;
  baseUnit: string;
};
/** A confirmation shortage with saved line labels and the outstanding base quantity. */
export type OrderConfirmationStockWarning = OrderStockShortage &
  Pick<OrderLineSnapshot, "productName" | "variantName"> & {
    shortfallMilli: string;
  };
/** Keeps the existing order response and reports stock warnings on successful confirmation. */
export type OrderCommandResult = OrderRecord & {
  confirmationStockWarnings?: OrderConfirmationStockWarning[];
};
/** Priced line snapshots, combined totals and per-SKU stock shortages. */
export type OrderQuote = {
  lines: OrderLineSnapshot[];
  totals: OrderTotals;
  shortages: OrderStockShortage[];
};
/** Order header with whether the current revision has a recorded acceptance. */
export type OrderRow = OrderRecord & { accepted: boolean };
/** Current revision with visible history, saved invoice and actor-specific actions. */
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
/** Scoped order counts by status and a bounded recent-order list. */
export type OrderDashboard = {
  total: number;
  statuses: Record<OrderStatus, number>;
  recent: OrderRow[];
};
/** Stable filter input value paired with its display label. */
export type FilterChoice = { value: string; label: string };
/** Seller and customer choices for the management grid. */
export type OrderFilterOptions = { sellers: FilterChoice[]; customers: FilterChoice[] };
