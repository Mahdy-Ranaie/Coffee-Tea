import { notFound } from "next/navigation";
import { catalogManagementRouteId } from "@/application/validation/catalog-management";
import { CatalogManagementDetail } from "@/features/catalog/catalog-management-detail";
import { requireCatalogScreen } from "@/server/authorization/catalog-preview";

/** Opens a live variant detail only under current management read authorization. */
export default async function Page({ params }: { params: Promise<{ variantId: string }> }) {
  const { mode } = await requireCatalogScreen("variants");
  const id = catalogManagementRouteId.safeParse((await params).variantId);
  if (mode !== "live" || !id.success) notFound();
  return <CatalogManagementDetail view="variants" id={id.data} />;
}
