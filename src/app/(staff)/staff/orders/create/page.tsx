import { getOrderMessages } from "@/features/orders/messages";
import { OrderEditor } from "@/features/orders/order-editor";
import { requireOrderPageActor } from "@/server/authorization/orders";
import { createOrderService } from "@/server/composition/orders";
import { getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export default async function CreateOrderPage() {
  const actor = await requireOrderPageActor("sell");
  const [{ locale }, { categories, groups }] = await Promise.all([
    getPreferences(),
    createOrderService().editorFilters(actor),
  ]);
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">{getOrderMessages(locale).create}</h1>
      <OrderEditor locale={locale} categories={categories} groups={groups} />
    </section>
  );
}
