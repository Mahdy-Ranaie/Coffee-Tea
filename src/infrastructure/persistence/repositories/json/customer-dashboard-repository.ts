/**
 * Provides customer-owned profile, order and invoice reads.
 * @module customer-experience
 */

import "server-only";

import type {
  CustomerOrderQuery,
  CustomerOrderRow,
  ICustomerDashboardRepository,
} from "@/application/interfaces/customer-dashboard-repository";
import { customerOrderDetail } from "@/application/services/customer-orders";
import { pageProjectedRows } from "../generic/in-memory-read-repository";
import type { JsonOrderStore } from "./order-store";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/**
 * Projects the owned profile and externally visible orders from a single committed order snapshot.
 * @serviceId public-customer-experience
 */
export class JsonCustomerDashboardRepository implements ICustomerDashboardRepository {
  constructor(private readonly store: JsonOrderStore) {}

  /** Shares the dashboard visibility rules across reads from a single committed fixture snapshot. */
  private async visible(customerId: number) {
    const [{ customers }, { state }] = await Promise.all([
      this.store.readCatalog(),
      this.store.readState(),
    ]);
    const customer = customers.find((record) => record.id === customerId && record.active);
    if (!customer) return null;
    const confirmed = new Set(
      state.invoices
        .filter((invoice) => invoice.kind === "confirmed")
        .map((invoice) => invoice.orderId),
    );
    const finalInvoices = new Map(
      state.invoices
        .filter((invoice) => invoice.kind === "final")
        .map((invoice) => [invoice.orderId, invoice.number]),
    );
    const acceptedRevisions = new Set(
      state.acceptances.map(({ orderId, revision }) => JSON.stringify([orderId, revision])),
    );
    const cancelledAfterSubmission = new Set(
      state.history
        .filter(({ previous, next }) => previous === "PENDING" && next === "CANCELLED")
        .map(({ orderId }) => orderId),
    );
    const orders = state.orders
      .filter(
        (order) =>
          order.customer.id === customerId &&
          (["CONFIRMED", "PROCESSING", "READY", "COMPLETED"].includes(order.status) ||
            (order.status === "PENDING" &&
              acceptedRevisions.has(JSON.stringify([order.id, order.revision]))) ||
            (order.status === "CANCELLED" &&
              (confirmed.has(order.id) ||
                (cancelledAfterSubmission.has(order.id) &&
                  acceptedRevisions.has(JSON.stringify([order.id, order.revision])))))),
      )
      .sort(
        (first, second) =>
          second.createdAt.localeCompare(first.createdAt) || first.id.localeCompare(second.id),
      )
      .map(({ id, number, status, createdAt, total }) => ({
        id,
        number,
        status,
        createdAt,
        total,
        invoiceNumber: status === "COMPLETED" ? finalInvoices.get(id) : undefined,
      }));
    const { name, code, mobile } = customer;
    return { profile: { name, code, mobile }, orders, state };
  }

  /** @inheritDoc */
  async readDashboard(customerId: number) {
    const data = await this.visible(customerId);
    if (!data) return null;
    return {
      profile: data.profile,
      orders: data.orders
        .slice(0, 10)
        .map(({ number, status, createdAt, total, invoiceNumber }) => ({
          number,
          status,
          createdAt,
          total,
          invoiceNumber,
        })),
    };
  }

  /** @inheritDoc */
  async findOrders(customerId: number, query: CustomerOrderQuery) {
    const data = await this.visible(customerId);
    return pageProjectedRows<CustomerOrderRow, CustomerOrderQuery>(data?.orders ?? [], query, {
      searchValues: (row) => [row.number],
      matchesFilters: (row, filters) => !filters.status || row.status === filters.status,
      compare: (a, b, field) =>
        field === "total"
          ? BigInt(a.total) < BigInt(b.total)
            ? -1
            : BigInt(a.total) > BigInt(b.total)
              ? 1
              : 0
          : a[field].localeCompare(b[field]),
      compareTies: (a, b) => a.id.localeCompare(b.id),
    });
  }

  /** @inheritDoc */
  async readOrder(customerId: number, orderId: string) {
    const data = await this.visible(customerId);
    const order = data?.orders.find((row) => row.id === orderId);
    if (!data || !order) return null;
    const current = data.state.orders.find((row) => row.id === orderId);
    const matches = (row: { orderId: string; revision: number }) =>
      row.orderId === orderId && row.revision === current?.revision;
    const revision = data.state.revisions.find(matches);
    if (!revision || revision.customer.id !== customerId) return null;
    const invoice = data.state.invoices.find(
      (row) => row.orderId === orderId && row.kind === "final",
    );
    return customerOrderDetail(
      order,
      data.state.items.filter(matches),
      order.invoiceNumber && invoice ? invoice.totals : revision.totals,
    );
  }

  /** @inheritDoc */
  async readFinalInvoice(customerId: number, orderId: string) {
    const data = await this.visible(customerId);
    if (!data?.orders.some((row) => row.id === orderId && row.status === "COMPLETED")) return null;
    return (
      data.state.invoices.find((row) => row.orderId === orderId && row.kind === "final") ?? null
    );
  }
}
