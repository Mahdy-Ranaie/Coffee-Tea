import { UnitManagementPreview } from "@/features/catalog/catalog-unit-price-screens";
import { requireCatalogScreen } from "@/server/authorization/catalog-preview";
import { createCatalogManagementReader } from "@/server/composition/catalog-management";
import { UnitCompatibilityGrid } from "@/features/catalog/unit-compatibility-grid";

/** Opens Unit management after current staff authorization. */
export default async function Page() {
  const context = await requireCatalogScreen("units");
  const compatibilityAvailable =
    context.mode === "live" &&
    (await (await createCatalogManagementReader()).unitCompatibilityAvailable());
  return (
    <div className="space-y-6">
      <UnitManagementPreview />
      {compatibilityAvailable && <UnitCompatibilityGrid />}
    </div>
  );
}
