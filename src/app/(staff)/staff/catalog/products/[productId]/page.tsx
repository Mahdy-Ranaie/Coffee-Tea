import { notFound } from "next/navigation";
import { catalogManagementRouteId } from "@/application/validation/catalog-management";
import { CatalogManagementDetail } from "@/features/catalog/catalog-management-detail";
import { requireCatalogScreen } from "@/server/authorization/catalog-preview";

/** Opens a live product detail only under current management read authorization. */
export default async function Page({ params }: { params: Promise<{ productId: string }> }) {
  const { mode } = await requireCatalogScreen("products");
  const id = catalogManagementRouteId.safeParse((await params).productId);
  if (mode !== "live" || !id.success) notFound();
  return <CatalogManagementDetail view="products" id={id.data} />;
}
