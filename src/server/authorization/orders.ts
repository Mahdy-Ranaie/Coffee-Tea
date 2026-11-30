import "server-only";

import { notFound } from "next/navigation";
import type { OrderActor } from "@/application/dto/orders";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import { OrderError } from "@/domain/errors/order-error";
import { getStaffIdentity, requireStaffPageIdentity } from "@/server/authorization/staff";

/**
 * Resolves the active staff actor used by order REST handlers.
 * @throws OrderError if the request has no staff identity or the staff account lacks order access.
 */
export async function requireOrderApiActor(): Promise<OrderActor> {
  const identity = await getStaffIdentity();
  if (!identity) throw new OrderError("UNAUTHENTICATED");
  return { ...identity.user, actions: identity.actions };
}

/** Requires the page's executable action and any additional data dependencies used by the page. */
export async function requireOrderPageActor(
  action: AuthorizationAction,
  ...dependencies: AuthorizationAction[]
) {
  const { user, actions } = await requireStaffPageIdentity(action);
  if (dependencies.some((dependency) => !actions.has(dependency))) notFound();
  return { ...user, actions };
}
