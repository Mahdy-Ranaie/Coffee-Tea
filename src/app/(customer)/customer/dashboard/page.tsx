import Link from "next/link";
import { notFound } from "next/navigation";
import { rialFormat } from "@/features/orders/display";
import { getOrderMessages } from "@/features/orders/messages";
import { createJalaliDateFormatter } from "@/lib/dates";
import { getMessages } from "@/lib/messages";
import { requireCustomerPageIdentity } from "@/server/authorization/customer";
import { createCustomerDashboardRepository } from "@/server/composition/orders";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Displays the signed-in customer's profile and recent visible order and invoice summaries. */
export default async function CustomerDashboard() {
  const [{ user, customerId }, { locale }] = await Promise.all([
    requireCustomerPageIdentity(),
    getPreferences(),
  ]);
  const dashboard = await (await createCustomerDashboardRepository()).readDashboard(customerId);
  if (!dashboard) notFound();
  const labels = getMessages(locale);
  const orderLabels = getOrderMessages(locale);
  const date = createJalaliDateFormatter(locale, getShopTimeZone());
  const { profile, orders } = dashboard;

  return (
    <section className="space-y-8">
      <header>
        <h1 className="text-3xl font-semibold sm:text-4xl">{labels.customerDashboard}</h1>
        <p className="mt-2 text-muted-foreground">{user.name}</p>
      </header>
      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-xl font-semibold">{profile.name}</h2>
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3 text-sm">
          <div>
            <dt className="text-muted-foreground">{labels.customerCode}</dt>
            <dd>
              <bdi>{profile.code}</bdi>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{labels.customerMobile}</dt>
            <dd>
              <bdi>{profile.mobile}</bdi>
            </dd>
          </div>
        </dl>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">
          <Link className="text-primary underline underline-offset-4" href="/customer/orders">
            {labels.recentCustomerOrders}
          </Link>
        </h2>
        {orders.length ? (
          <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card">
            {orders.map((order) => (
              <li key={order.number} className="space-y-2 p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <bdi className="font-semibold">{order.number}</bdi>
                  <span>
                    {orderLabels[order.status]} · {rialFormat(order.total, locale)}{" "}
                    {orderLabels.rial}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
                  <time dateTime={order.createdAt}>{date.format(new Date(order.createdAt))}</time>
                  {order.invoiceNumber && (
                    <span>
                      {labels.invoiceNumber} <bdi>{order.invoiceNumber}</bdi>
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-border/60 bg-card p-4 text-muted-foreground">
            {labels.noCustomerOrders}
          </p>
        )}
      </section>
    </section>
  );
}
