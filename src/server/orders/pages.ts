import "server-only";

import { notFound } from "next/navigation";
import { orderIdSchema } from "@/application/validation/orders";
import { OrderError } from "@/domain/errors/order-error";

/** Validates an order route parameter and renders the not-found state on rejection. */
export function pageOrderId(value: string) {
  const parsed = orderIdSchema.safeParse(value);
  if (!parsed.success) notFound();
  return parsed.data;
}

/** Maps denied or missing reads to the same not-found page and propagates unexpected failures. */
export async function orderPageRead<T>(operation: Promise<T>) {
  try {
    return await operation;
  } catch (error) {
    if (error instanceof OrderError && (error.code === "FORBIDDEN" || error.code === "NOT_FOUND"))
      notFound();
    throw error;
  }
}
