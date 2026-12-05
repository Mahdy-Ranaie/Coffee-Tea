import { notFound } from "next/navigation";
import { catalogCustomerId } from "@/application/validation/catalog";
import { getCatalogMessages } from "@/features/catalog/messages";
import { ProductCatalog } from "@/features/catalog/product-catalog";
import { StaffQueryProvider as CatalogQueryProvider } from "@/features/orders/staff-query-provider";
import { requireOrderPageActor } from "@/server/authorization/orders";
import { createProductCatalogService } from "@/server/composition/orders";
import { getCatalogPreferences, getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens the clean seller presentation route without the surrounding staff workspace. */
export default async function CustomerPresentationPage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string }>;
}) {
  await requireOrderPageActor("catalog.present");
  const customer = catalogCustomerId.safeParse((await searchParams).customerId);
  if (!customer.success) notFound();
  const [{ locale }, categories, preferences] = await Promise.all([
    getPreferences(),
    createProductCatalogService().then((service) => service.categories()),
    getCatalogPreferences("presentation"),
  ]);
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">
        {getCatalogMessages(locale).presentation}
      </h1>
      <CatalogQueryProvider>
        <ProductCatalog
          audience="presentation"
          customerId={customer.data}
          locale={locale}
          categories={categories}
          initialPreferences={preferences}
        />
      </CatalogQueryProvider>
    </section>
  );
}
