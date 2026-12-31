import { ProductsPreview } from "@/features/catalog/catalog-preview-grids";
import {
  renderCatalogPreview,
  type CatalogPreviewSearch,
} from "@/features/catalog/catalog-preview-route";

/** Renders the authorized product grid and contextual category filter. */
export default async function Page({ searchParams }: { searchParams: CatalogPreviewSearch }) {
  return renderCatalogPreview(
    (await searchParams).categoryId,
    "categories",
    (id) => <ProductsPreview initialCategory={id} />,
    "management",
  );
}
