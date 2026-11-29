import type { Discount } from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";

/** Base-unit precision used for inventory and sale quantities. */
export const quantityScale = 1_000n;
const rateScale = 10_000n;

/**
 * Converts validated unsigned decimal text to a scaled integer without floating-point arithmetic.
 * @param value - Decimal text with at most the requested precision.
 * @param decimals - Number of fractional digits in the output scale.
 */
export function scaledDecimal(value: string, decimals: number): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

/**
 * Rounds a nonnegative numerator to the nearest integer, with halves rounded up.
 * @example
 * ```ts
 * roundAmount(7500n, 1000n); // 8n
 * ```
 */
export function roundAmount(value: bigint, divisor: bigint) {
  return (value + divisor / 2n) / divisor;
}

/** Applies a nonnegative basis-point rate to an integer amount with half-up rounding. */
export function applyRate(value: bigint, basisPoints: bigint) {
  return roundAmount(value * basisPoints, rateScale);
}

/**
 * Calculates a fixed or percentage discount and checks both the configured cap and the underlying amount.
 * @param amount - Nonnegative amount in rial to discount.
 * @param spec - Validated fixed amount or decimal percentage.
 * @param limitBps - Maximum allowed rate in basis points.
 * @param field - Validation path to report on rejection.
 * @returns Allowed discount rounded to whole rial.
 * @throws OrderError when the discount exceeds the basis-point cap or amount.
 */
export function discountAmount(amount: bigint, spec: Discount, limitBps: number, field: string) {
  const result =
    spec.kind === "fixed" ? BigInt(spec.value) : applyRate(amount, scaledDecimal(spec.value, 2));
  if (
    (spec.kind === "percent" && scaledDecimal(spec.value, 2) > BigInt(limitBps)) ||
    result > applyRate(amount, BigInt(limitBps)) ||
    result > amount
  )
    throw new OrderError("INVALID_INPUT", field);
  return result;
}
