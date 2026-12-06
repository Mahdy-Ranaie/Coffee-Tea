import Link from "next/link";
import { z } from "zod";
import { buttonStyles } from "@/components/ui/button";
import { orderStatuses } from "@/domain/entities/order";
import { getOrderMessages } from "@/features/orders/messages";
import { OrdersGrid } from "@/features/orders/orders-grid";
import { requireOrderPageActor } from "@/server/authorization/orders";
import { getPreferences } from "@/server/composition/preferences";
import { getShopTimeZone } from "@/server/config/shop";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export default async function MyOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { actions } = await requireOrderPageActor("order.list");
  const [{ locale }, filters] = await Promise.all([getPreferences(), searchParams]);
  const labels = getOrderMessages(locale);
  const initialStatus = z.enum(orderStatuses).safeParse(filters.status).data;
  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold sm:text-4xl">{labels.myOrders}</h1>
        {actions.has("order.create") && (
          <Link href="/staff/orders/create" className={buttonStyles("positive")}>
            {labels.create}
          </Link>
        )}
      </header>
      <OrdersGrid
        key={initialStatus ?? "all"}
        scope="mine"
        locale={locale}
        timeZone={getShopTimeZone()}
        initialStatus={initialStatus}
      />
    </section>
  );
}
