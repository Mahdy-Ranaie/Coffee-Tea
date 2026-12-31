import Link from "next/link";
import { notFound } from "next/navigation";
import { catalogManagementRouteId } from "@/application/validation/catalog-management";
import { gridQueryFields } from "@/application/validation/grid-query";
import { CatalogAvailability, CatalogImage, CatalogPrice } from "@/features/catalog/catalog-views";
import { getMessages } from "@/lib/messages";
import { createProductCatalogService } from "@/server/composition/orders";
import { getCatalogPreferences, getPreferences } from "@/server/composition/preferences";
import { gridPageSizes } from "@/types/data-grid";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Reads a bounded page of published Variants at the public price. Invalid and unavailable Products share a 404. */
export default async function ProductDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const product = catalogManagementRouteId.safeParse((await params).id);
  const page = gridQueryFields.page.safeParse((await searchParams).page);
  if (!product.success || !page.success) notFound();

  const [service, { locale }, preferences] = await Promise.all([
    createProductCatalogService(),
    getPreferences(),
    getCatalogPreferences("public"),
  ]);
  const { items, total, totalPages } = await service.browse({
    productId: product.data,
    page: page.data,
    pageSize: gridPageSizes[0],
    search: "",
    filters: {},
    sortBy: "name",
    sortOrder: "asc",
  });
  if (!total) notFound();

  const labels = getMessages(locale);
  const first = items[0];
  if (!first) {
    return (
      <div className="space-y-3">
        <p role="status">{labels.grid.empty}</p>
        <Link href={`/catalog/${product.data}`} className="text-primary underline">
          {labels.grid.page.replace("{page}", "1").replace("{totalPages}", String(totalPages))}
        </Link>
      </div>
    );
  }

  return (
    <article className="space-y-6">
      <Link href="/catalog" className="text-primary underline underline-offset-4">
        {labels.catalog}
      </Link>
      <header className="flex flex-col gap-5 sm:flex-row">
        <CatalogImage item={first} preferences={preferences} />
        <div className="min-w-0 space-y-2">
          <p className="text-sm text-muted-foreground">{first.category}</p>
          <h1 className="text-3xl font-semibold">{first.name}</h1>
          {first.description && <p className="whitespace-pre-line">{first.description}</p>}
        </div>
      </header>
      <ul className="divide-y divide-border">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
            <div>
              <h2 className="font-semibold">{item.variantName}</h2>
              <bdi className="text-sm text-muted-foreground">{item.sku}</bdi>
            </div>
            <div className="text-primary">
              <CatalogPrice item={item} locale={locale} all />
            </div>
            <CatalogAvailability item={item} locale={locale} />
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <nav className="flex flex-wrap gap-4">
          {page.data > 1 && <Link href={`?page=${page.data - 1}`}>{labels.grid.previous}</Link>}
          {page.data < totalPages && (
            <Link href={`?page=${page.data + 1}`}>{labels.grid.next}</Link>
          )}
        </nav>
      )}
    </article>
  );
}
