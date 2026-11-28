import "server-only";

import { notFound } from "next/navigation";
import { orderIdSchema } from "@/application/validation/orders";
import { OrderError } from "@/domain/errors/order-error";

export function pageOrderId(value: string) {
  const parsed = orderIdSchema.safeParse(value);
  if (!parsed.success) notFound();
  return parsed.data;
}

export async function orderPageRead<T>(operation: Promise<T>) {
  try {
    return await operation;
  } catch (error) {
    if (error instanceof OrderError && (error.code === "FORBIDDEN" || error.code === "NOT_FOUND"))
      notFound();
    throw error;
  }
}
