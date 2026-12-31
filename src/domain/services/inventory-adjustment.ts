import { scaledDecimal } from "./order-arithmetic";
/** Approved single-location stock correction types. */
export const inventoryAdjustmentKinds = ["increase", "decrease", "damage", "expiry"] as const;
/** Stable correction type stored in the management audit. */
export type InventoryAdjustmentKind = (typeof inventoryAdjustmentKinds)[number];
const decimalBalance = /^\d{1,13}(?:\.\d{1,6})?$/;
const decimalMagnitude = /^\d{1,13}(?:\.\d{1,3})?$/;
const scale = 1_000_000n;
/** Exact projected balance. Rejects invalid magnitudes, incompatible base precision, shortage and DECIMAL(19,6) overflow. Actual authority and versions are rechecked transactionally. */
export function projectInventoryAdjustment(
  balance: string,
  quantity: string,
  kind: InventoryAdjustmentKind,
  maxDecimals: number,
): string | null {
  if (
    typeof balance !== "string" ||
    typeof quantity !== "string" ||
    !decimalBalance.test(balance) ||
    !decimalMagnitude.test(quantity) ||
    !Number.isInteger(maxDecimals) ||
    maxDecimals < 0 ||
    maxDecimals > 6
  )
    return null;
  const before = scaledDecimal(balance, 6),
    delta = scaledDecimal(quantity, 6),
    step = 10n ** BigInt(6 - maxDecimals);
  if (delta <= 0n || before % step !== 0n || delta % step !== 0n) return null;
  const after = kind === "increase" ? before + delta : before - delta;
  if (after < 0n || after >= 10n ** 19n) return null;
  return String(after / scale) + "." + String(after % scale).padStart(6, "0");
}
