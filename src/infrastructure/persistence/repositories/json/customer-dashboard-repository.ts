/**
 * Provides customer-owned profile, order and invoice reads.
 * @module customer-experience
 */

import "server-only";

import type { ICustomerDashboardRepository } from "@/application/interfaces/customer-dashboard-repository";
import type { JsonOrderStore } from "./order-store";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/**
 * Projects the owned profile and externally visible orders from a single committed order snapshot.
 * @serviceId public-customer-experience
 */
export class JsonCustomerDashboardRepository implements ICustomerDashboardRepository {
  constructor(private readonly store: JsonOrderStore) {}

  /** Returns up to ten recent owned orders which have reached customer-visible fulfillment. */
  async readDashboard(customerId: number) {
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
    const orders = state.orders
      .filter(
        (order) =>
          order.customer.id === customerId &&
          (["CONFIRMED", "PROCESSING", "READY", "COMPLETED"].includes(order.status) ||
            (order.status === "CANCELLED" && confirmed.has(order.id))),
      )
      .sort(
        (first, second) =>
          second.createdAt.localeCompare(first.createdAt) || first.id.localeCompare(second.id),
      )
      .slice(0, 10)
      .map(({ id, number, status, createdAt, total }) => ({
        number,
        status,
        createdAt,
        total,
        invoiceNumber: finalInvoices.get(id),
      }));
    const { name, code, mobile } = customer;
    return { profile: { name, code, mobile }, orders };
  }
}
