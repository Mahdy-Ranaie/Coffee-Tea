import "server-only";

import { notFound } from "next/navigation";
import type { OrderActor } from "@/application/dto/orders";
import { canManageOrders, canSell } from "@/application/services/order-service";
import { OrderError } from "@/domain/errors/order-error";
import { getStaffIdentity, requireStaffPageIdentity } from "@/server/authorization/staff";

export async function requireOrderApiActor(): Promise<OrderActor> {
  const identity = await getStaffIdentity();
  if (!identity) throw new OrderError("UNAUTHENTICATED");
  return identity.user;
}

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
