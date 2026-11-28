import type { Discount } from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";

export const quantityScale = 1_000n;
const rateScale = 10_000n;

export function scaledDecimal(value: string, decimals: number): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

export function roundAmount(value: bigint, divisor: bigint) {
  return (value + divisor / 2n) / divisor;
}

export function applyRate(value: bigint, basisPoints: bigint) {
  return roundAmount(value * basisPoints, rateScale);
}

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
