import type { OrderErrorCode } from "@/domain/errors/order-error";

export type FieldErrors = Record<string, string[]>;

export type RequestError = {
  code: OrderErrorCode | "INTERNAL_ERROR";
  fields?: FieldErrors;
};

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: RequestError };
