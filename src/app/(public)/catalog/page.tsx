import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { ProductCatalog } from "@/features/catalog/product-catalog";
import { StaffQueryProvider as CatalogQueryProvider } from "@/features/orders/staff-query-provider";
import { getMessages } from "@/lib/messages";
import { createProductCatalogService } from "@/server/composition/orders";
import { getCatalogPreferences, getPreferences } from "@/server/composition/preferences";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens the public catalog with category navigation and browser-specific presentation preferences. */
export default async function Catalog() {
  const [{ locale }, categories, preferences] = await Promise.all([
    getPreferences(),
    createProductCatalogService().then((service) => service.categories()),
    getCatalogPreferences("public"),
  ]);
  const labels = getMessages(locale);

  return (
    <section className="space-y-6">
      <h1 className="text-4xl font-semibold">{labels.catalog}</h1>
      <div className="flex flex-wrap gap-3">
        <Link href="/customer/dashboard" className={buttonStyles("neutral")}>
          {labels.customer}
        </Link>
        {!isolatedSqlSelected() && (
          <Link href="/demo" className={buttonStyles("neutral")}>
            {labels.demo}
          </Link>
        )}
      </div>
      <CatalogQueryProvider>
        <ProductCatalog
          audience="public"
          locale={locale}
          categories={categories}
          initialPreferences={preferences}
        />
      </CatalogQueryProvider>
    </section>
  );
}
