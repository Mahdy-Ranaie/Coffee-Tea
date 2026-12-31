import { renderInventoryRead } from "@/features/catalog/inventory-read-page";

/** Renders the independently authorized read-only Inventory collection. */
export default async function Page() {
  return renderInventoryRead("allocations");
}
