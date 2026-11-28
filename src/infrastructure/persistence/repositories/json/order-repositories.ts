import "server-only";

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

function orderRow(state: OrderState, record: OrderRecord): OrderRow {
  return {
    ...record,
    accepted: state.acceptances.some(
      (a) => a.orderId === record.id && a.revision === record.revision,
    ),
  };
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export class JsonOrderReadRepository implements IOrderReadRepository {
  private readonly day: Intl.DateTimeFormat;

  constructor(
    private readonly store: JsonOrderStore,
    private readonly ownerId: number | null,
    timeZone: string,
  ) {
    this.day = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }

  private includes(order: OrderRecord) {
    return this.ownerId === null || order.creatorId === this.ownerId;
  }

  private jalaliDay(iso: string) {
    const parts = Object.fromEntries(
      this.day.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]),
    );
    return [parts.year, parts.month, parts.day].join("-");
  }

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

  async filterOptions() {
    const { users, customers } = await this.store.readCatalog();
    return {
      sellers: users
        .filter((user) => user.roles.includes("Seller"))
        .map((user) => ({ value: String(user.id), label: user.name })),
      customers: customers.map((customer) => ({
        value: String(customer.id),
        label: customer.code + " · " + customer.name,
      })),
    };
  }
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export class JsonOrderCatalogRepository implements IOrderCatalogRepository {
  constructor(
    private readonly store: JsonOrderStore,
    private readonly now: () => string,
  ) {}

  async readPricingContext() {
    const [catalog, { state }] = await Promise.all([
      this.store.readCatalog(),
      this.store.readState(),
    ]);
    return { catalog, allocations: state.allocations };
  }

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

  async getCustomer(id: number) {
    const { customers } = await this.store.readCatalog();
    const customer = customers.find((item) => item.id === id && item.active);
    return customer ? customerOption(customer) : null;
  }

  private async productOptions(customerId: number, sellerId: number, ids?: ReadonlySet<number>) {
    const { catalog, allocations } = await this.readPricingContext();
    const at = this.now();
    const customer = requireOrderCustomer(catalog, customerId);
    const products = new Map(catalog.products.filter((p) => p.active).map((p) => [p.id, p]));
    const units = new Map(catalog.units.map((unit) => [unit.id, unit]));
    return catalog.variants.flatMap((variant): ProductOption[] => {
      const product = products.get(variant.productId);
      if (!variant.active || !product || (ids && !ids.has(variant.id))) return [];
      const options = variant.units.flatMap(({ unitId, baseFactor }) => {
        const unit = units.get(unitId);
        const price = priceUnit(catalog, customer, variant.id, unitId);
        return unit && price ? [{ ...unit, ...price, baseFactor }] : [];
      });
      if (!options.length) return [];
      return [
        {
          id: variant.id,
          productId: product.id,
          name: product.name,
          variantName: variant.name,
          sku: variant.sku,
          barcode: variant.barcode,
          category: product.category,
          thumbnail: product.thumbnail,
          baseUnit: variant.baseUnit,
          allocatedMilli: String(availableStock(catalog, allocations, sellerId, variant.id, at)),
          units: options,
        },
      ];
    });
  }

  getProducts(customerId: number, sellerId: number, variantIds: number[]) {
    return this.productOptions(customerId, sellerId, new Set(variantIds));
  }

  async findProducts(customerId: number, sellerId: number, query: ProductQuery) {
    const rows = await this.productOptions(customerId, sellerId);
    const repository = new InMemoryReadRepository<ProductOption, number, ProductQuery>(
      async () => new Map(rows.map((row) => [row.id, row])),
      {
        searchValues: (row) => [row.name, row.variantName, row.sku, row.barcode ?? ""],
        matchesFilters: (row, filters) => !filters.category || filters.category === row.category,
        compare: (a, b, key) => compare(productColumns[key](a), productColumns[key](b)),
        compareTies: (a, b) => a.id - b.id,
      },
    );
    return repository.findMany(query);
  }

  async categories() {
    const { products } = await this.store.readCatalog();
    return categoryChoices(products.filter((row) => row.active).map((row) => row.category));
  }

  async customerGroups() {
    const { customers } = await this.store.readCatalog();
    return categoryChoices(customers.filter((row) => row.active).map((row) => row.group));
  }
}
