import type {
  CustomerOption,
  CustomerQuery,
  FilterChoice,
  OrderDashboard,
  OrderDetail,
  OrderFilterOptions,
  OrderQuery,
  OrderRow,
  OrderActor,
  ProductOption,
  ProductQuery,
} from "@/application/dto/orders";
import type { IReadRepository } from "@/application/interfaces/repository";
import type {
  InventoryBatch,
  InventoryMovement,
  OrderAcceptance,
  OrderAudit,
  OrderInvoice,
  OrderItem,
  OrderRecord,
  OrderRevision,
  OrderStatusEvent,
  PricingPolicy,
  SellerAllocation,
} from "@/domain/entities/order";
import type { GridPage } from "@/types/data-grid";

/** Current order customer data used to resolve pricing and evaluate credit warnings. */
export type CatalogCustomer = Omit<CustomerOption, "creditWarning"> & {
  mobile: string;
  creditLimit: string;
  active: boolean;
  priceList: string;
};
/** Product fields shared across sellable variants in the order catalog. */
export type CatalogProduct = {
  id: number;
  name: string;
  category: string;
  categoryCode?: string;
  description?: string;
  active: boolean;
  published?: boolean;
  thumbnail?: string;
};
/** Orderable SKU with sale units and conversion factors to its base inventory unit. */
export type CatalogVariant = {
  id: number;
  productId: number;
  name: string;
  sku: string;
  barcode?: string;
  active: boolean;
  units: { unitId: string; baseFactor: number }[];
  baseUnit: string;
};
/** Unit label and decimal precision accepted by draft validation. */
export type CatalogUnit = { id: string; label: string; maxDecimals: number };
/** Rial price keyed by SKU and unit, with an optional fixed customer or price list. */
export type CatalogPrice = {
  variantId: number;
  unitId: string;
  priceList?: string;
  customerId?: number;
  amount: string;
};
/** Reference data used together to validate selections, calculate quotes and check allocation eligibility. */
export type OrderCatalog = {
  customers: CatalogCustomer[];
  products: CatalogProduct[];
  variants: CatalogVariant[];
  units: CatalogUnit[];
  prices: CatalogPrice[];
  batches: InventoryBatch[];
  policy: PricingPolicy;
};

/** Transaction-owned mutable order, inventory and audit collections published as a unit. */
export type OrderState = {
  orders: OrderRecord[];
  items: OrderItem[];
  revisions: OrderRevision[];
  history: OrderStatusEvent[];
  acceptances: OrderAcceptance[];
  invoices: OrderInvoice[];
  allocations: SellerAllocation[];
  movements: InventoryMovement[];
  audit: OrderAudit[];
};

/** Queries orders within the ownership scope established by the caller. */
export interface IOrderReadRepository extends Pick<
  IReadRepository<OrderRow, string, OrderQuery>,
  "findMany"
> {
  /** Loads saved revision, item, acceptance, status and invoice data for a visible order. */
  getDetail(id: string): Promise<Omit<OrderDetail, "actions" | "canEdit"> | null>;
  /** Counts visible orders by dashboard bucket and returns recent activity. */
  dashboard(): Promise<OrderDashboard>;
  /** Returns the seller and customer choices used by the management grid. */
  filterOptions(): Promise<OrderFilterOptions>;
}

/** Read port for active order selections and the reference data needed to quote drafts. */
export interface IOrderCatalogRepository {
  /** Returns a filtered and paginated page of active customer choices. */
  findCustomers(query: CustomerQuery): Promise<GridPage<CustomerOption>>;
  /** Resolves an active customer by ID or returns null. */
  getCustomer(id: number): Promise<CustomerOption | null>;
  /** Returns matching active SKU choices with customer-specific pricing and seller stock. */
  findProducts(
    customerId: number,
    sellerId: number,
    query: ProductQuery,
  ): Promise<GridPage<ProductOption>>;
  /** Resolves selected SKU IDs for an existing draft in the given customer and seller context. */
  getProducts(customerId: number, sellerId: number, variantIds: number[]): Promise<ProductOption[]>;
  /** Lists active product categories for the editor filter. */
  categories(): Promise<FilterChoice[]>;
  /** Lists groups belonging to active customers for the editor filter. */
  customerGroups(): Promise<FilterChoice[]>;
  /** Loads reference data and current seller allocations for a read-only quote. */
  readPricingContext(): Promise<{ catalog: OrderCatalog; allocations: SellerAllocation[] }>;
}

/** Order and inventory data scoped to a single Unit of Work attempt. */
export interface IOrderTransactionRepository {
  catalog: OrderCatalog;
  state: OrderState;
  /** Looks up an order by ID in the working snapshot before ownership checks. */
  findOrder(id: string): OrderRecord | undefined;
  /** Returns the next order sequence number within a locked SQL create transaction. */
  nextOrderSequence?(): number;
  /** Checks for a previously issued invoice within the same locked order. */
  hasInvoice?(kind: OrderInvoice["kind"]): boolean;
}

/** Verified server context and target for one order Unit of Work. */
export interface OrderWorkScope {
  actor: OrderActor;
  kind: "create" | "edit" | "command";
  orderId: string;
}

/** Executes one existing order workflow against its transaction-owned state. */
export interface IOrderUnitOfWork {
  /** Resolves the actor and order scope before running and committing the callback. */
  execute<T>(
    work: (repositories: IOrderTransactionRepository) => Promise<T>,
    scope: OrderWorkScope,
  ): Promise<T>;
}
