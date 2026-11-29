/** Expected order workflow failures mapped to localized messages and HTTP statuses. */
export type OrderErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "ACCEPTANCE_REQUIRED"
  | "SHORT_STOCK"
  | "UNAVAILABLE_PRODUCT";

/** Carries a known workflow failure and an optional field path to the delivery boundary. */
export class OrderError extends Error {
  constructor(
    public readonly code: OrderErrorCode,
    public readonly field?: string,
  ) {
    super(code);
    this.name = "OrderError";
  }
}
