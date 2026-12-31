import { notFound } from "next/navigation";
import { LiveVariantConversionEditor } from "@/features/catalog/catalog-live-variant-conversions";
import { renderProductVariantWrite } from "@/features/catalog/catalog-preview-route";

/** Opens conversion maintenance only with its independent live action. */
export default async function Page({ params }: { params: Promise<{ variantId: string }> }) {
  return renderProductVariantWrite(
    (await params).variantId,
    "variants",
    "editVariantUnits",
    (id, mode) => {
      if (mode !== "live" || id === undefined) notFound();
      return <LiveVariantConversionEditor id={id} />;
    },
  );
}
