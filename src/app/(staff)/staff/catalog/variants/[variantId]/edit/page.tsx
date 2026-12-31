import { LiveVariantEditor } from "@/features/catalog/catalog-live-editors";
import { VariantEditor } from "@/features/catalog/catalog-preview-editors";
import { renderProductVariantWrite } from "@/features/catalog/catalog-preview-route";

/** Renders the authorized live or fixture editor for variants/[variantId]/edit. */
export default async function Page({ params }: { params: Promise<{ variantId: string }> }) {
  return renderProductVariantWrite(
    (await params).variantId,
    "variants",
    "editVariant",
    (id, mode) => (mode === "preview" ? <VariantEditor id={id} /> : <LiveVariantEditor id={id!} />),
  );
}
