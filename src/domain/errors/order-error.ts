export type OrderErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "ACCEPTANCE_REQUIRED"
  | "SHORT_STOCK"
  | "UNAVAILABLE_PRODUCT";

export class OrderError extends Error {
  constructor(
    public readonly code: OrderErrorCode,
    public readonly field?: string,
  ) {
    super(code);
    this.name = "OrderError";
  }
}
