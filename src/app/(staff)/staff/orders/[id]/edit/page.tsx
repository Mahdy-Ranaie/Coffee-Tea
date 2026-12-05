import { getOrderMessages } from "@/features/orders/messages";
import { OrderEditor } from "@/features/orders/order-editor";
import { requireOrderPageActor } from "@/server/authorization/orders";
import { createOrderService, createProductCatalogService } from "@/server/composition/orders";
import { getCatalogPreferences, getPreferences } from "@/server/composition/preferences";
import { orderPageRead, pageOrderId } from "@/server/orders/pages";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Loads an owned editable draft and its catalog preferences without changing the saved revision. */
export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireOrderPageActor("order.edit", "order.detail", "order.editorOptions");
  const id = pageOrderId((await params).id);
  const service = await createOrderService();
  const [{ locale }, { groups }, initial, categories, catalogPreferences] = await Promise.all([
    getPreferences(),
    service.editorFilters(actor),
    orderPageRead(service.editorSelection(actor, id)),
    createProductCatalogService().then((service) => service.categories()),
    getCatalogPreferences("selection"),
  ]);
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">
        {getOrderMessages(locale).edit} · <bdi>{initial.detail.order.number}</bdi>
      </h1>
      <OrderEditor
        locale={locale}
        categories={categories}
        groups={groups}
        initial={initial}
        catalogPreferences={catalogPreferences}
      />
    </section>
  );
}
