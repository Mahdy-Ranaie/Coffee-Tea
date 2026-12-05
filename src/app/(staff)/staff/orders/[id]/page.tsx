import { OrderDetails } from "@/features/orders/order-detail";
import { requireOrderPageActor } from "@/server/authorization/orders";
import { createOrderService } from "@/server/composition/orders";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";
import { orderPageRead, pageOrderId } from "@/server/orders/pages";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireOrderPageActor("order.detail");
  const id = pageOrderId((await params).id);
  const [{ locale }, initial] = await Promise.all([
    getPreferences(),
    orderPageRead(createOrderService().then((service) => service.detail(actor, id))),
  ]);
  return <OrderDetails initial={initial} locale={locale} timeZone={getShopTimeZone()} />;
}
