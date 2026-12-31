import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomerOrders } from "@/application/services/customer-orders";
import { orderIdSchema } from "@/application/validation/orders";
import { displayQuantity, rialFormat } from "@/features/orders/display";
import { InvoiceDownload } from "@/features/orders/invoice-download";
import { getOrderMessages } from "@/features/orders/messages";
import { PricingSummary } from "@/features/orders/pricing-fields";
import { createJalaliDateFormatter } from "@/lib/dates";
import { getMessages } from "@/lib/messages";
import { requireCustomerPageIdentity } from "@/server/authorization/customer";
import { createCustomerDashboardRepository } from "@/server/composition/orders";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Displays the authorized saved revision without staff metadata or current catalog lookups. */
export default async function CustomerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { customerId } = await requireCustomerPageIdentity();
  const id = orderIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const orders = new CustomerOrders(await createCustomerDashboardRepository(), customerId);
  const order = await orders.detail(id.data);
  if (!order) notFound();
  const { locale } = await getPreferences();
  const labels = getOrderMessages(locale);
  const date = createJalaliDateFormatter(locale, getShopTimeZone());
  return (
    <article className="space-y-5">
      <Link href="/customer/orders" className="text-primary underline">
        {getMessages(locale).recentCustomerOrders}
      </Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">
          {labels.orderNumber} <bdi>{order.number}</bdi>
        </h1>
        <p>
          {labels[order.status]}{" "}
          <time dateTime={order.createdAt}>{date.format(new Date(order.createdAt))}</time>
        </p>
      </header>
      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card">
          {order.items.map((item, index) => (
            <li key={index} className="space-y-1 p-4">
              <h2 className="font-semibold">
                {item.productName} / {item.variantName}
              </h2>
              <p>
                <bdi>{item.sku}</bdi> / {displayQuantity(item.quantityMilli, locale)}{" "}
                {item.unitLabel}
              </p>
              <p>
                {labels.price} <bdi>{rialFormat(item.price, locale)}</bdi> {labels.rial}
              </p>
              <p>
                {labels.itemDiscount} <bdi>{rialFormat(item.itemDiscount, locale)}</bdi>{" "}
                {labels.rial}
              </p>
              <p>
                {labels.subtotal} <bdi>{rialFormat(item.gross, locale)}</bdi> {labels.rial}
              </p>
            </li>
          ))}
        </ul>
        <div className="space-y-3">
          <PricingSummary totals={order.totals} labels={labels} locale={locale} />
          {order.invoiceNumber ? (
            <>
              <p>
                {labels.invoice} <bdi>{order.invoiceNumber}</bdi>
              </p>
              <InvoiceDownload url={`/api/v1/customer/orders/${id.data}/invoice`} labels={labels} />
            </>
          ) : (
            <p>
              {labels.invoice} / {labels.unavailable}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
