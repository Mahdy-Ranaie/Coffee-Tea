import { VariantsPreview } from "@/features/catalog/catalog-preview-grids";
import {
  renderCatalogPreview,
  type CatalogPreviewSearch,
} from "@/features/catalog/catalog-preview-route";

/** Renders the authorized variant grid and contextual product filter. */
export default async function Page({ searchParams }: { searchParams: CatalogPreviewSearch }) {
  return renderCatalogPreview(
    (await searchParams).productId,
    "products",
    (id) => <VariantsPreview initialProduct={id} />,
    "management",
  );
}
