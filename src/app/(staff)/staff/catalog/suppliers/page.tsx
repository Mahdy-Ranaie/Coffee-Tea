import { SuppliersPreview } from "@/features/catalog/inventory-preview-screens";
import { requireCatalogScreen } from "@/server/authorization/catalog-preview";

/** Opens the authorized Supplier management screen or the explicit preview. */
export default async function Page() {
  await requireCatalogScreen("suppliers");
  return <SuppliersPreview />;
}
