import { LiveProductEditor } from "@/features/catalog/catalog-live-editors";
import { ProductEditor } from "@/features/catalog/catalog-preview-editors";
import { renderProductVariantWrite } from "@/features/catalog/catalog-preview-route";

/** Renders the authorized live or fixture editor for products/[productId]/edit. */
export default async function Page({ params }: { params: Promise<{ productId: string }> }) {
  return renderProductVariantWrite(
    (await params).productId,
    "products",
    "editProduct",
    (id, mode) => (mode === "preview" ? <ProductEditor id={id} /> : <LiveProductEditor id={id!} />),
  );
}
