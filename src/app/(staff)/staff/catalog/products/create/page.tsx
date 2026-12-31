import { LiveProductEditor } from "@/features/catalog/catalog-live-editors";
import { ProductEditor } from "@/features/catalog/catalog-preview-editors";
import {
  renderProductVariantWrite,
  type CatalogPreviewSearch,
} from "@/features/catalog/catalog-preview-route";

/** Renders the authorized live or fixture editor for products/create. */
export default async function Page({ searchParams }: { searchParams: CatalogPreviewSearch }) {
  return renderProductVariantWrite(
    (await searchParams).categoryId,
    "categories",
    "createProduct",
    (id, mode) =>
      mode === "preview" ? (
        <ProductEditor initialCategory={id} />
      ) : (
        <LiveProductEditor initialCategory={id} />
      ),
  );
}
