import type {
  CustomerOption,
  CustomerQuery,
  FilterChoice,
  OrderDashboard,
  OrderDetail,
  OrderFilterOptions,
  OrderQuery,
  OrderRow,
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

export type CatalogCustomer = Omit<CustomerOption, "creditWarning"> & {
  mobile: string;
  creditLimit: string;
  active: boolean;
  priceList: string;
};
export type CatalogProduct = {
  id: number;
  name: string;
  category: string;
  active: boolean;
  thumbnail?: string;
};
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
export type CatalogUnit = { id: string; label: string; maxDecimals: number };
export type CatalogPrice = {
  variantId: number;
  unitId: string;
  priceList?: string;
  customerId?: number;
  amount: string;
};
export type CatalogUser = {
  id: number;
  name: string;
  mobile: string;
  roles: string[];
  isSuperAdmin: boolean;
  isActive: boolean;
};

export type OrderCatalog = {
  users: CatalogUser[];
  customers: CatalogCustomer[];
  products: CatalogProduct[];
  variants: CatalogVariant[];
  units: CatalogUnit[];
  prices: CatalogPrice[];
  batches: InventoryBatch[];
  policy: PricingPolicy;
};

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

export interface IOrderReadRepository extends Pick<
  IReadRepository<OrderRow, string, OrderQuery>,
  "findMany"
> {
  getDetail(id: string): Promise<Omit<OrderDetail, "actions" | "canEdit"> | null>;
  dashboard(): Promise<OrderDashboard>;
  filterOptions(): Promise<OrderFilterOptions>;
}

export interface IOrderCatalogRepository {
  findCustomers(query: CustomerQuery): Promise<GridPage<CustomerOption>>;
  getCustomer(id: number): Promise<CustomerOption | null>;
  findProducts(
    customerId: number,
    sellerId: number,
    query: ProductQuery,
  ): Promise<GridPage<ProductOption>>;
  getProducts(customerId: number, sellerId: number, variantIds: number[]): Promise<ProductOption[]>;
  categories(): Promise<FilterChoice[]>;
  customerGroups(): Promise<FilterChoice[]>;
  readPricingContext(): Promise<{ catalog: OrderCatalog; allocations: SellerAllocation[] }>;
}

export interface IOrderTransactionRepository {
  catalog: OrderCatalog;
  state: OrderState;
  findOrder(id: string): OrderRecord | undefined;
}
