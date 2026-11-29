import type { OrderErrorCode } from "@/domain/errors/order-error";

/** Validation error keys grouped by field path. */
export type FieldErrors = Record<string, string[]>;

/** Safe request failure code and optional field diagnostics. */
export type RequestError = {
  code: OrderErrorCode | "INTERNAL_ERROR";
  fields?: FieldErrors;
};

/** Transport result containing either a typed success payload or a structured request error. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: RequestError };
