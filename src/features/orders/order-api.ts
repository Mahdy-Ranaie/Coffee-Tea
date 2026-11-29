import type { ApiResult, RequestError } from "@/types/api";
import type { OrderMessages } from "./messages";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export const ordersApi = "/api/v1/staff/orders";
export const orderListKey = ["staff-orders"] as const;

/** Carries a structured staff order API error into UI mutation and query state. */
export class OrderApiError extends Error {
  constructor(readonly error: RequestError) {
    super(error.code);
    this.name = "OrderApiError";
  }
}

/** Fetches the typed order API response and surfaces transport and API errors. */
export async function orderFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const result: ApiResult<T> = await response.json();
  if (!result.ok) throw new OrderApiError(result.error);
  if (!response.ok) throw new Error("Order request failed.");
  return result.data;
}

/** Sends a JSON mutation through the shared order API response boundary. */
export function orderMutation<T>(url: string, method: "POST" | "PATCH", body: unknown) {
  return orderFetch<T>(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Maps the API failure to an available localized order message. */
export function orderErrorMessage(error: unknown, labels: OrderMessages) {
  if (!(error instanceof OrderApiError)) return labels.failed;
  switch (error.error.code) {
    case "FORBIDDEN":
    case "UNAUTHENTICATED":
      return labels.forbidden;
    case "CONFLICT":
      return labels.conflict;
    case "SHORT_STOCK":
      return labels.shortStock;
    case "ACCEPTANCE_REQUIRED":
      return labels.acceptRequired;
    case "UNAVAILABLE_PRODUCT":
      return labels.unavailable;
    case "INVALID_INPUT":
      return labels.invalid;
    default:
      return labels.failed;
  }
}
