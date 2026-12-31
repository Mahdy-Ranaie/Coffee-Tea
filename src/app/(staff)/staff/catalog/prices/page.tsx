import { ProductPricesPreview } from "@/features/catalog/catalog-unit-price-screens";
import { requireCatalogScreen } from "@/server/authorization/catalog-preview";

/** Opens Product Prices for staff with explicit authority over at least one price scope. */
export default async function Page() {
  const { priceScope } = await requireCatalogScreen("prices");
  return (
    <ProductPricesPreview
      priceScopes={priceScope === "both" ? ["list", "customer"] : [priceScope]}
    />
  );
}
