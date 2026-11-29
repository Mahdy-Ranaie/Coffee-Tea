import "server-only";

import { notFound } from "next/navigation";
import type { OrderActor } from "@/application/dto/orders";
import { canManageOrders, canSell } from "@/application/services/order-service";
import { OrderError } from "@/domain/errors/order-error";
import { getStaffIdentity, requireStaffPageIdentity } from "@/server/authorization/staff";

/**
 * Resolves the active staff actor used by order REST handlers.
 * @throws OrderError if the request has no staff identity or the staff account lacks order access.
 */
export async function requireOrderApiActor(): Promise<OrderActor> {
  const identity = await getStaffIdentity();
  if (!identity) throw new OrderError("UNAUTHENTICATED");
  if (!canManageOrders(identity.user) && !canSell(identity.user)) throw new OrderError("FORBIDDEN");
  return identity.user;
}

/** Requires staff identity and hides the order page if the requested role is unavailable. */
export async function requireOrderPageActor(access: "sell" | "manage" | "view") {
  const { user } = await requireStaffPageIdentity();
  const permitted =
    access === "sell"
      ? canSell(user)
      : access === "manage"
        ? canManageOrders(user)
        : canSell(user) || canManageOrders(user);
  if (!permitted) notFound();
  return user;
}
