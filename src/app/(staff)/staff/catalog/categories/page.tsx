import { CategoriesPreview } from "@/features/catalog/catalog-preview-grids";
import { renderCatalogPreview } from "@/features/catalog/catalog-preview-route";

/** Renders the authorized catalog category grid. */
export default async function Page() {
  return renderCatalogPreview(undefined, "categories", () => <CategoriesPreview />, "management");
}
