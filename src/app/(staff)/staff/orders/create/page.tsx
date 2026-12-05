import { getOrderMessages } from "@/features/orders/messages";
import { OrderEditor } from "@/features/orders/order-editor";
import { requireOrderPageActor } from "@/server/authorization/orders";
import { createOrderService, createProductCatalogService } from "@/server/composition/orders";
import { getCatalogPreferences, getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens the seller draft editor with the shared catalog and saved selection preferences. */
export default async function CreateOrderPage() {
  const actor = await requireOrderPageActor("order.create", "order.editorOptions");
  const [{ locale }, { groups }, categories, catalogPreferences] = await Promise.all([
    getPreferences(),
    createOrderService().then((service) => service.editorFilters(actor)),
    createProductCatalogService().then((service) => service.categories()),
    getCatalogPreferences("selection"),
  ]);
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">{getOrderMessages(locale).create}</h1>
      <OrderEditor
        locale={locale}
        categories={categories}
        groups={groups}
        catalogPreferences={catalogPreferences}
      />
    </section>
  );
}
