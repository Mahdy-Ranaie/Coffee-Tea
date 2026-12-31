import type {
  CustomerOrderDetail,
  CustomerOrderQuery,
  CustomerOrderRow,
  ICustomerDashboardRepository,
} from "@/application/interfaces/customer-dashboard-repository";
import type { OrderLineSnapshot, OrderTotals } from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";

/** Projects saved values only. Never return the raw revision or internal notes to a customer. */
export function customerOrderDetail(
  order: CustomerOrderRow,
  items: OrderLineSnapshot[],
  totals: OrderTotals,
): CustomerOrderDetail {
  const { subtotal, discountTotal, taxTotal, chargeTotal, total } = totals;
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    total: order.total,
    ...(order.invoiceNumber && order.status === "COMPLETED"
      ? { invoiceNumber: order.invoiceNumber }
      : {}),
    items: items.map(
      ({
        productName,
        variantName,
        sku,
        quantityMilli,
        unitLabel,
        price,
        itemDiscount,
        gross,
      }) => ({
        productName,
        variantName,
        sku,
        quantityMilli,
        unitLabel,
        price,
        itemDiscount,
        gross,
      }),
    ),
    totals: { subtotal, discountTotal, taxTotal, chargeTotal, total },
  };
}

/** Binds one verified account association to all customer history reads for a request. */
export class CustomerOrders {
  /** Receives the current association from server authorization, never from a request parameter. */
  constructor(
    private readonly repository: ICustomerDashboardRepository,
    private readonly customerId: number,
  ) {}

  /** Returns the requested page within the authenticated customer's visibility scope. */
  list(query: CustomerOrderQuery) {
    return this.repository.findOrders(this.customerId, query);
  }

  /** Returns only the customer's saved order projection, or null when unavailable. */
  detail(orderId: string) {
    return this.repository.readOrder(this.customerId, orderId);
  }

  /** Rejects foreign or nonfinal snapshots before the private PDF service can access storage. */
  async invoice(orderId: string) {
    const invoice = await this.repository.readFinalInvoice(this.customerId, orderId);
    if (
      invoice?.kind !== "final" ||
      invoice.orderId !== orderId ||
      invoice.revision.orderId !== orderId ||
      invoice.revision.customer.id !== this.customerId
    ) {
      throw new OrderError("NOT_FOUND");
    }
    return invoice;
  }
}
