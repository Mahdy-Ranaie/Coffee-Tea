import { requireStaffPageIdentity } from "@/server/authorization/staff";
import { requireInventoryRead } from "@/application/services/inventory-read";
import { inventoryReadViews, type InventoryReadView } from "@/application/dto/inventory-read";
import { inventoryReadConfigured } from "@/server/composition/inventory";
import { getPreferences } from "@/server/composition/preferences";
import { notFound } from "next/navigation";
import { InventoryReadScreen } from "./inventory-read-screen";

/** Resolves the same independent authority as the GET endpoint before displaying Inventory reads and authorized management controls. */
export async function renderInventoryRead(view: InventoryReadView) {
  const actor = await requireStaffPageIdentity(
    view === "movements" ? "inventory.movements.read" : "inventory.stock.read",
  );
  const scope = requireInventoryRead(actor, view);
  const views = inventoryReadViews.filter((item) =>
    actor.actions.has(item === "movements" ? "inventory.movements.read" : "inventory.stock.read"),
  );
  if (!views.includes(view)) notFound();
  const { locale } = await getPreferences();
  return (
    <InventoryReadScreen
      view={view}
      locale={locale}
      actorId={actor.user.id}
      all={scope.sellerId === null}
      costs={scope.costs}
      views={views}
      available={inventoryReadConfigured()}
      opening={scope.sellerId === null && actor.actions.has("inventory.batches.create")}
      supplierLookup={actor.actions.has("inventory.suppliers.lookup")}
      adjustments={scope.adjustments === true}
    />
  );
}
