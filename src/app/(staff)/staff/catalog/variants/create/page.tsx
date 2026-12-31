import { VariantEditor } from "@/features/catalog/catalog-preview-editors";
import { LiveVariantConversionEditor } from "@/features/catalog/catalog-live-variant-conversions";
import {
  renderProductVariantWrite,
  type CatalogPreviewSearch,
} from "@/features/catalog/catalog-preview-route";

/** Renders the independently authorized live Variant creation editor or explicit preview. */
export default async function Page({ searchParams }: { searchParams: CatalogPreviewSearch }) {
  return renderProductVariantWrite(
    (await searchParams).productId,
    "products",
    "createVariant",
    (id, mode) =>
      mode === "preview" ? (
        <VariantEditor initialProduct={id} />
      ) : (
        <LiveVariantConversionEditor initialProduct={id} />
      ),
  );
}
