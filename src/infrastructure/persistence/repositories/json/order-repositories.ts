import "server-only";

import type {
  CatalogCategory,
  CatalogContext,
  CatalogQuery,
  SellerCatalogItem,
} from "@/application/dto/catalog";
import type { IProductCatalogRepository } from "@/application/interfaces/product-catalog-repository";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type {
  CustomerOption,
  CustomerQuery,
  OrderDashboard,
  OrderDetail,
  OrderQuery,
  OrderRow,
  ProductOption,
  ProductQuery,
} from "@/application/dto/orders";
import type {
  CatalogCustomer,
  IOrderCatalogRepository,
  IOrderReadRepository,
  OrderState,
} from "@/application/interfaces/order-repository";
import { priceUnit, requireOrderCustomer } from "@/application/services/order-pricing-service";
import { availableStock } from "@/application/services/order-stock";
import { AccountType } from "@/domain/entities/account";
import { orderStatuses, type OrderRecord, type OrderStatus } from "@/domain/entities/order";
import { InMemoryReadRepository } from "@/infrastructure/persistence/repositories/generic/in-memory-read-repository";
import type { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const compare = (a: string | number, b: string | number) => collator.compare(String(a), String(b));
const categoryChoices = (values: string[]) =>
  [...new Set(values)].sort(collator.compare).map((value) => ({ value, label: value }));
const orderColumns = {
  number: (row: OrderRow) => row.number,
  customer: (row: OrderRow) => row.customer.name,
  seller: (row: OrderRow) => row.creatorName,
  status: (row: OrderRow) => orderStatuses.indexOf(row.status),
  total: (row: OrderRow) => row.total,
  createdAt: (row: OrderRow) => row.createdAt,
  updatedAt: (row: OrderRow) => row.updatedAt,
};
const productColumns = {
  name: (row: ProductOption) => row.name,
  sku: (row: ProductOption) => row.sku,
  category: (row: ProductOption) => row.category,
  price: (row: ProductOption) => row.units[0].price,
  stock: (row: ProductOption) => row.allocatedMilli,
};

/** Resolves direct or descendant category codes with cycle-safe traversal. */
function categoryScope(categories: readonly CatalogCategory[], code: string, descendants: boolean) {
  const included = new Set([code]);
  if (!descendants) return included;
  const children = new Map<string, string[]>();
  for (const row of categories) {
    if (row.parent) children.set(row.parent, [...(children.get(row.parent) ?? []), row.code]);
  }
  for (const parent of included) {
    for (const child of children.get(parent) ?? []) included.add(child);
  }
  return included;
}

/** Compares optional price limits against exact integer rial in the variant's first selling unit. */
function withinPrice(price: string, min?: string, max?: string) {
  const value = BigInt(price);
  return (min === undefined || value >= BigInt(min)) && (max === undefined || value <= BigInt(max));
}

/** Projects customer details and compares current debt with the saved credit limit. */
function customerOption(customer: CatalogCustomer): CustomerOption {
  const { id, code, name, type, group, businessName, debt, offerBps } = customer;
  return {
    id,
    code,
    name,
    type,
    group,
    businessName,
    debt,
    offerBps,
    creditWarning: BigInt(debt) > BigInt(customer.creditLimit),
  };
}

/** Marks whether acceptance was recorded for the current revision. */
function orderRow(state: OrderState, record: OrderRecord): OrderRow {
  return {
    ...record,
    accepted: state.acceptances.some(
      (a) => a.orderId === record.id && a.revision === record.revision,
    ),
  };
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Reads seller-scoped or cross-seller order views from one committed JSON snapshot per request. */
export class JsonOrderReadRepository implements IOrderReadRepository {
  private readonly day: Intl.DateTimeFormat;

  constructor(
    private readonly store: JsonOrderStore,
    private readonly ownerId: number | null,
    timeZone: string,
    private readonly readUsers: () => Promise<readonly AuthenticatedIdentity["user"][]>,
  ) {
    this.day = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }

  /** Checks whether the order belongs to this repository's configured ownership scope. */
  private includes(order: OrderRecord) {
    return this.ownerId === null || order.creatorId === this.ownerId;
  }

  /** Builds a sortable Jalali date key using the configured shop time zone. */
  private jalaliDay(iso: string) {
    const parts = Object.fromEntries(
      this.day.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
    );
    return [parts.year, parts.month, parts.day].join("-");
  }

  /**
   * Returns the page and match count after filtering by ownership, search fields and Jalali dates.
   */
  async findMany(query: OrderQuery) {
    const { state } = await this.store.readState();
    const rows = state.orders
      .filter((order) => this.includes(order))
      .map((order) => orderRow(state, order));
    const repository = new InMemoryReadRepository<OrderRow, string, OrderQuery>(
      async () => new Map(rows.map((row) => [row.id, row])),
      {
        searchValues: (row) => [row.number, row.customer.name, row.customer.code, row.creatorName],
        matchesFilters: (row, filters) => {
          const date = filters.from || filters.to ? this.jalaliDay(row.createdAt) : "";
          return (
            (!filters.status || row.status === filters.status) &&
            (!filters.seller || String(row.creatorId) === filters.seller) &&
            (!filters.customer || String(row.customer.id) === filters.customer) &&
            (!filters.from || date >= filters.from) &&
            (!filters.to || date <= filters.to)
          );
        },
        compare: (a, b, key) => compare(orderColumns[key](a), orderColumns[key](b)),
        compareTies: (a, b) => a.id.localeCompare(b.id),
      },
    );
    return repository.findMany(query);
  }

  /**
   * {@inheritDoc application/interfaces/order-repository!IOrderReadRepository#getDetail}
   * @throws Error when a visible saved order is missing its current revision.
   */
  async getDetail(id: string): Promise<Omit<OrderDetail, "actions" | "canEdit"> | null> {
    const { state } = await this.store.readState();
    const order = state.orders.find((row) => row.id === id && this.includes(row));
    if (!order) return null;

    const current = (row: { orderId: string; revision: number }) =>
      row.orderId === id && row.revision === order.revision;
    const revision = state.revisions.find(current);
    if (!revision) throw new Error("Order revision is missing.");
    return {
      order,
      revision,
      items: state.items.filter(current),
      acceptance: state.acceptances.find(current) ?? null,
      history: state.history.filter((event) => event.orderId === id),
      invoice:
        state.invoices.find((invoice) => invoice.orderId === id && invoice.kind === "final") ??
        null,
    };
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderReadRepository#dashboard} */
  async dashboard(): Promise<OrderDashboard> {
    const { state } = await this.store.readState();
    const orders = state.orders.filter((row) => this.includes(row));
    const statuses = Object.fromEntries(orderStatuses.map((status) => [status, 0])) as Record<
      OrderStatus,
      number
    >;
    for (const order of orders) statuses[order.status]++;
    const recent = orders
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
      .slice(0, 5)
      .map((order) => orderRow(state, order));
    return { total: orders.length, statuses, recent };
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderReadRepository#filterOptions} */
  async filterOptions() {
    const [users, { customers }] = await Promise.all([this.readUsers(), this.store.readCatalog()]);
    return {
      sellers: users
        .filter(
          (user) =>
            user.isActive &&
            user.accountType === AccountType.STAFF &&
            user.roles.includes("Seller"),
        )
        .map((user) => ({ value: String(user.id), label: user.name })),
      customers: customers.map((customer) => ({
        value: String(customer.id),
        label: customer.code + " · " + customer.name,
      })),
    };
  }
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Joins the JSON catalog, current allocation balances and pricing policy for order selection. */
export class JsonOrderCatalogRepository
  implements IOrderCatalogRepository, IProductCatalogRepository
{
  constructor(
    private readonly store: JsonOrderStore,
    private readonly now: () => string,
  ) {}

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#readPricingContext} */
  async readPricingContext() {
    const [catalog, { state }] = await Promise.all([
      this.store.readCatalog(),
      this.store.readState(),
    ]);
    return { catalog, allocations: state.allocations };
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#findCustomers} */
  async findCustomers(query: CustomerQuery) {
    const { customers } = await this.store.readCatalog();
    const repository = new InMemoryReadRepository<CatalogCustomer, number, CustomerQuery>(
      async () => new Map(customers.filter((row) => row.active).map((row) => [row.id, row])),
      {
        searchValues: (row) => [row.code, row.name, row.mobile, row.businessName ?? ""],
        matchesFilters: (row, filters) =>
          (!filters.type || filters.type === row.type) &&
          (!filters.group || filters.group === row.group),
        compare: (a, b, key) => compare(a[key], b[key]),
        compareTies: (a, b) => a.id - b.id,
      },
    );
    const page = await repository.findMany(query);
    return { ...page, items: page.items.map(customerOption) };
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#getCustomer} */
  async getCustomer(id: number) {
    const { customers } = await this.store.readCatalog();
    const customer = customers.find((item) => item.id === id && item.active);
    return customer ? customerOption(customer) : null;
  }

  /** Builds active variants with priced units and stock from the shop fixture or only the current seller. */
  private async productOptions(context: CatalogContext, ids?: ReadonlySet<number>) {
    const { catalog, allocations } = await this.readPricingContext();
    const at = this.now();
    const customer =
      "customerId" in context ? requireOrderCustomer(catalog, context.customerId) : context;
    const sellers =
      "sellerId" in context
        ? [context.sellerId]
        : [...new Set(allocations.map(({ sellerId }) => sellerId))];
    const products = new Map(
      catalog.products
        .filter(
          (product) => product.active && ("sellerId" in context || product.published === true),
        )
        .map((product) => [product.id, product]),
    );
    const units = new Map(catalog.units.map((unit) => [unit.id, unit]));
    return catalog.variants.flatMap((variant): SellerCatalogItem[] => {
      const product = products.get(variant.productId);
      if (!variant.active || !product || (ids && !ids.has(variant.id))) return [];
      const options = variant.units.flatMap(({ unitId, baseFactor }) => {
        const unit = units.get(unitId);
        const price = priceUnit(catalog, customer, variant.id, unitId);
        return unit && price ? [{ ...unit, ...price, baseFactor }] : [];
      });
      if (!options.length) return [];
      const stock = sellers.reduce(
        (sum, sellerId) => sum + availableStock(catalog, allocations, sellerId, variant.id, at),
        0n,
      );
      return [
        {
          id: variant.id,
          productId: product.id,
          name: product.name,
          variantName: variant.name,
          sku: variant.sku,
          barcode: variant.barcode,
          category: product.category,
          categoryCode: product.categoryCode ?? product.category.toLowerCase(),
          description: product.description ?? "",
          thumbnail: product.thumbnail,
          baseUnit: variant.baseUnit,
          allocatedMilli: String(stock),
          available: stock > 0n,
          units: options,
        },
      ];
    });
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#getProducts} */
  getProducts(customerId: number, sellerId: number, variantIds: number[]) {
    return this.productOptions({ customerId, sellerId }, new Set(variantIds));
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#findProducts} */
  async findProducts(customerId: number, sellerId: number, query: ProductQuery) {
    return this.pageProducts(await this.productOptions({ customerId, sellerId }), query, true);
  }

  /** {@inheritDoc application/interfaces/product-catalog-repository!IProductCatalogRepository#findCatalog} */
  async findCatalog(context: CatalogContext, query: CatalogQuery) {
    return this.pageProducts(await this.productOptions(context), query, false);
  }

  /** Reuses bounded grid queries for both the legacy selector request and hierarchy-aware requests. */
  private async pageProducts(
    rows: SellerCatalogItem[],
    query: CatalogQuery,
    legacyCategory: boolean,
  ) {
    const { category, categoryScope: scope } = query.filters;
    const codes =
      category && !legacyCategory
        ? categoryScope(
            scope === "descendants" ? await this.catalogCategories() : [],
            category,
            scope === "descendants",
          )
        : null;
    const repository = new InMemoryReadRepository<SellerCatalogItem, number, CatalogQuery>(
      async () => new Map(rows.map((row) => [row.id, row])),
      {
        searchValues: (row) => [row.name, row.variantName, row.sku, row.barcode ?? ""],
        matchesFilters: (row, filters) =>
          (!category || (codes ? codes.has(row.categoryCode) : category === row.category)) &&
          (!filters.variant ||
            row.variantName
              .normalize("NFC")
              .toLowerCase()
              .includes(filters.variant.normalize("NFC").toLowerCase())) &&
          (!filters.availability || row.available === (filters.availability === "available")) &&
          withinPrice(row.units[0].price, filters.minPrice, filters.maxPrice),
        compare: (a, b, key) => compare(productColumns[key](a), productColumns[key](b)),
        compareTies: (a, b) => a.id - b.id,
      },
    );
    return repository.findMany(query);
  }

  /** {@inheritDoc application/interfaces/product-catalog-repository!IProductCatalogRepository#catalogCategories} */
  catalogCategories() {
    return this.store.readCategories();
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#categories} */
  async categories() {
    const { products } = await this.store.readCatalog();
    return categoryChoices(products.filter((row) => row.active).map((row) => row.category));
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#customerGroups} */
  async customerGroups() {
    const { customers } = await this.store.readCatalog();
    return categoryChoices(customers.filter((row) => row.active).map((row) => row.group));
  }
}
