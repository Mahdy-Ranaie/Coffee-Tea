import type { QueryClient } from "@tanstack/react-query";
import type { InventoryAdjustmentInput } from "@/application/validation/inventory-adjustment";

/** Submits a single confirmed correction and invalidates only Inventory reads, including uncertain or stale outcomes. The caller retains the draft on rejection. */
export async function submitInventoryAdjustment(
  input: InventoryAdjustmentInput,
  client: Pick<QueryClient, "invalidateQueries">,
): Promise<void> {
  try {
    const response = await fetch("/api/v1/staff/inventory/adjustments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw Error("Inventory correction rejected");
    const result = (await response.json()) as { ok: boolean };
    if (!result.ok) throw Error("Inventory correction rejected");
  } finally {
    await client.invalidateQueries({ queryKey: ["inventory-read"] }).catch(() => undefined);
  }
}
