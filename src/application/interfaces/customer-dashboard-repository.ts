import type { GridPage, GridRequest } from "@/types/data-grid";
import type {
  OrderInvoice,
  OrderLineSnapshot,
  OrderTotals,
  OrderStatus,
} from "@/domain/entities/order";

/** Customer-visible profile and bounded order summaries with no internal data. */
export type CustomerDashboardData = {
  profile: { name: string; code: string; mobile: string };
  orders: {
    number: string;
    status: OrderStatus;
    createdAt: string;
    total: string;
    invoiceNumber?: string;
  }[];
};

/** Only customer-visible columns are searchable, sortable or returned by the history grid. */
export type CustomerOrderRow = CustomerDashboardData["orders"][number] & { id: string };
/** Bounded customer order pagination with number search and an optional status filter. */
export type CustomerOrderQuery = GridRequest<
  "number" | "createdAt" | "status" | "total",
  { status: OrderStatus }
>;

/** Saved selling data excludes staff notes, allocation details and pricing internals. */
export type CustomerOrderDetail = CustomerOrderRow & {
  items: Pick<
    OrderLineSnapshot,
    | "productName"
    | "variantName"
    | "sku"
    | "quantityMilli"
    | "unitLabel"
    | "price"
    | "itemDiscount"
    | "gross"
  >[];
  totals: Pick<OrderTotals, "subtotal" | "discountTotal" | "taxTotal" | "chargeTotal" | "total">;
};

/** Reads the profile and visible order history for a verified customer scope. */
export interface ICustomerDashboardRepository {
  /** Returns the active customer's read model or null when its profile is unavailable. */
  readDashboard(customerId: number): Promise<CustomerDashboardData | null>;
  /** Pages visible orders for the verified customer using bounded, validated grid inputs. */
  findOrders(customerId: number, query: CustomerOrderQuery): Promise<GridPage<CustomerOrderRow>>;
  /** Returns saved customer-facing values or null for a missing or hidden order. */
  readOrder(customerId: number, orderId: string): Promise<CustomerOrderDetail | null>;
  /** Reads the owned completed order's final snapshot for server-side PDF rendering only. */
  readFinalInvoice(customerId: number, orderId: string): Promise<OrderInvoice | null>;
}
