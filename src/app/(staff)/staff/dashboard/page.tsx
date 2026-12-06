import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { orderStatuses } from "@/domain/entities/order";
import { rialFormat } from "@/features/orders/display";
import { getOrderMessages } from "@/features/orders/messages";
import { createJalaliDateFormatter } from "@/lib/dates";
import { getMessages } from "@/lib/messages";
import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { createOrderService } from "@/server/composition/orders";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Shows staff identity and loads seller-owned metrics only for staff with seller access. */
export default async function StaffDashboard() {
  const { user, actions } = await requireStaffPageIdentity("staff.dashboard");
  const [{ locale }, stats] = await Promise.all([
    getPreferences(),
    actions.has("order.dashboard")
      ? createOrderService().then((service) => service.dashboard({ ...user, actions }))
      : null,
  ]);
  const labels = getOrderMessages(locale);
  const date = createJalaliDateFormatter(locale, getShopTimeZone());
  const number = new Intl.NumberFormat(locale);
  const metrics = stats
    ? [
        { label: labels.totalOrders, count: stats.total, href: "/staff/orders" },
        ...orderStatuses.map((status) => ({
          label: labels[status],
          count: stats.statuses[status],
          href: "/staff/orders?status=" + status,
        })),
      ]
    : [];

  return (
    <section className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">{labels.dashboard}</h1>
          <p className="mt-2 text-muted-foreground">
            {getMessages(locale).staffIdentity.replace("{name}", user.name)}
          </p>
        </div>
        {actions.has("order.create") && (
          <Link href="/staff/orders/create" className={buttonStyles("positive")}>
            {labels.create}
          </Link>
        )}
      </header>
      {stats ? (
        <>
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">{labels.myOrders}</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {metrics.map((metric) => (
                <Link
                  key={metric.href}
                  href={metric.href}
                  className="rounded-lg border border-border/60 bg-card p-4 hover:border-primary"
                >
                  <span className="block text-sm text-muted-foreground">{metric.label}</span>
                  <strong className="mt-2 block text-2xl">{number.format(metric.count)}</strong>
                </Link>
              ))}
            </div>
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">{labels.recent}</h2>
            {stats.recent.length ? (
              <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card">
                {stats.recent.map((order) => (
                  <li key={order.id}>
                    <Link
                      href={"/staff/orders/" + order.id}
                      className="flex flex-wrap items-start justify-between gap-3 p-4 hover:bg-muted"
                    >
                      <span>
                        <bdi className="font-semibold">{order.number}</bdi>
                        <span className="ms-2 text-sm text-muted-foreground">
                          {order.customer.name}
                        </span>
                      </span>
                      <span className="text-sm">
                        {labels[order.status]} · {rialFormat(order.total, locale)} {labels.rial}
                      </span>
                      <time dateTime={order.createdAt} className="text-sm text-muted-foreground">
                        {date.format(new Date(order.createdAt))}
                      </time>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-border/60 bg-card p-4 text-muted-foreground">
                {labels.noOrders}
              </p>
            )}
          </section>
        </>
      ) : actions.has("order.manageList") ? (
        <Link href="/staff/admin/orders" className={buttonStyles("neutral")}>
          {labels.adminOrders}
        </Link>
      ) : (
        <p className="text-muted-foreground">{getMessages(locale).noStaffOrderAccess}</p>
      )}
    </section>
  );
}
