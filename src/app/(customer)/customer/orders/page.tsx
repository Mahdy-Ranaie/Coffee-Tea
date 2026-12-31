import Link from "next/link";
import { CustomerOrdersGrid } from "@/features/orders/customer-orders-grid";
import { getMessages } from "@/lib/messages";
import { requireCustomerPageIdentity } from "@/server/authorization/customer";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";

/** Protects the history page independently of the layout and the grid endpoint. */
export default async function CustomerOrderHistory() {
  await requireCustomerPageIdentity();
  const { locale } = await getPreferences();
  const labels = getMessages(locale);
  return (
    <section className="space-y-5">
      <Link href="/customer/dashboard" className="text-primary underline">
        {labels.customerDashboard}
      </Link>
      <h1 className="text-3xl font-semibold">{labels.recentCustomerOrders}</h1>
      <CustomerOrdersGrid locale={locale} timeZone={getShopTimeZone()} />
    </section>
  );
}
