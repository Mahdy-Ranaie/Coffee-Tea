import "server-only";

import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { OrderDashboard, OrderDetail, OrderQuery, OrderRow } from "@/application/dto/orders";
import type { IOrderReadRepository, OrderState } from "@/application/interfaces/order-repository";
import { orderStatuses, type OrderRecord, type OrderStatus } from "@/domain/entities/order";
import { InMemoryReadRepository } from "@/infrastructure/persistence/repositories/generic/in-memory-read-repository";
import { OrderCatalogReader } from "../generic/order-catalog-reader";
import type { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const compare = (a: string | number, b: string | number) => collator.compare(String(a), String(b));
const orderColumns = {
  number: (row: OrderRow) => row.number,
  customer: (row: OrderRow) => row.customer.name,
  seller: (row: OrderRow) => row.creatorName,
  status: (row: OrderRow) => orderStatuses.indexOf(row.status),
  total: (row: OrderRow) => row.total,
  createdAt: (row: OrderRow) => row.createdAt,
  updatedAt: (row: OrderRow) => row.updatedAt,
};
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
    private readonly readSellers: () => Promise<
      readonly Pick<AuthenticatedIdentity["user"], "id" | "name">[]
    >,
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
    const [sellers, { customers }] = await Promise.all([
      this.readSellers(),
      this.store.readCatalog(),
    ]);
    return {
      sellers: sellers.map((user) => ({ value: String(user.id), label: user.name })),
      customers: customers.map((customer) => ({
        value: String(customer.id),
        label: customer.code + " · " + customer.name,
      })),
    };
  }
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Supplies the temporary JSON catalog and allocations to the shared catalog queries. */
export class JsonOrderCatalogRepository extends OrderCatalogReader {
  constructor(store: JsonOrderStore, now: () => string) {
    super(
      async () => {
        const [catalog, { state }] = await Promise.all([store.readCatalog(), store.readState()]);
        return { catalog, allocations: state.allocations };
      },
      () => store.readCategories(),
      now,
    );
  }
}
