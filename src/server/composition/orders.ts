import "server-only";

import { resolve } from "node:path";
import { OrderService } from "@/application/services/order-service";
import { OrderPricingService } from "@/application/services/order-pricing-service";
import {
  JsonOrderCatalogRepository,
  JsonOrderReadRepository,
} from "@/infrastructure/persistence/repositories/json/order-repositories";
import { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";
import { JsonUnitOfWork } from "@/infrastructure/persistence/unit-of-work/json-unit-of-work";
import { getShopTimeZone } from "@/server/config/shop";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function createOrderService() {
  const store = new JsonOrderStore(
    resolve(
      /* turbopackIgnore: true */ process.env.PRODUCT_FLOW_ORDER_DATA_DIR ?? "data/runtime/orders",
    ),
  );
  const now = () => new Date().toISOString();
  const timeZone = getShopTimeZone();
  return new OrderService(
    (ownerId) => new JsonOrderReadRepository(store, ownerId, timeZone),
    new JsonOrderCatalogRepository(store, now),
    new JsonUnitOfWork(store),
    new OrderPricingService(),
    now,
  );
}

export function orderRefreshInterval() {
  const parsed = Number(process.env.ORDER_REFRESH_INTERVAL_MS ?? 5000);
  return Number.isSafeInteger(parsed) && parsed >= 1000 && parsed <= 60_000 ? parsed : 5000;
}
