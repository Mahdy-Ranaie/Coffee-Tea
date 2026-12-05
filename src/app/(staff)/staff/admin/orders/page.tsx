import { getOrderMessages } from "@/features/orders/messages";
import { OrdersGrid } from "@/features/orders/orders-grid";
import { requireOrderPageActor } from "@/server/authorization/orders";
import { createOrderService, orderRefreshInterval } from "@/server/composition/orders";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export default async function AdminOrdersPage() {
  const actor = await requireOrderPageActor("order.manageList", "order.filterOptions");
  const [{ locale }, options] = await Promise.all([
    getPreferences(),
    createOrderService().then((service) => service.filterOptions(actor)),
  ]);
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">{getOrderMessages(locale).adminOrders}</h1>
      <OrdersGrid
        scope="admin"
        locale={locale}
        timeZone={getShopTimeZone()}
        options={options}
        refreshInterval={orderRefreshInterval()}
      />
    </section>
  );
}
