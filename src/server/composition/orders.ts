import "server-only";

import { OrderService } from "@/application/services/order-service";
import { OrderPricingService } from "@/application/services/order-pricing-service";
import { ProductCatalogService } from "@/application/services/product-catalog-service";
import {
  JsonOrderCatalogRepository,
  JsonOrderReadRepository,
} from "@/infrastructure/persistence/repositories/json/order-repositories";
import { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";
import { JsonCustomerDashboardRepository } from "@/infrastructure/persistence/repositories/json/customer-dashboard-repository";
import { JsonUnitOfWork } from "@/infrastructure/persistence/unit-of-work/json-unit-of-work";
import { getAuthorizationRuntime } from "@/server/composition/authorization";
import { getShopTimeZone } from "@/server/config/shop";
import { orderDataRoot } from "@/server/config/order-data";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Opens the order snapshot store shared by staff writes and customer reads. */
function createOrderStore() {
  return new JsonOrderStore(orderDataRoot(), undefined, async () =>
    (await getAuthorizationRuntime())?.repository.readCustomers(),
  );
}

/** Supplies the UTC timestamp used by both order fulfillment and catalog availability. */
function nowUtc() {
  return new Date().toISOString();
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Binds all catalog audiences to the shared product and order catalog adapter. */
export function createProductCatalogService() {
  return new ProductCatalogService(
    new JsonOrderCatalogRepository(createOrderStore(), nowUtc),
    process.env.PUBLIC_CATALOG_PRICE_LIST ?? "retail",
  );
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Binds order ports to a shared runtime snapshot store and the configured shop clock. */
export function createOrderService() {
  const store = createOrderStore();
  const timeZone = getShopTimeZone();
  const readSellers = async () => {
    const runtime = await getAuthorizationRuntime();
    if (!runtime) throw new Error("Current authorization is unavailable.");
    return runtime.service.eligibleAccounts("order.create");
  };
  return new OrderService(
    (ownerId) => new JsonOrderReadRepository(store, ownerId, timeZone, readSellers),
    new JsonOrderCatalogRepository(store, nowUtc),
    new JsonUnitOfWork(store),
    new OrderPricingService(),
    nowUtc,
  );
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Binds the customer dashboard read port to the current local order snapshots. */
export function createCustomerDashboardRepository() {
  return new JsonCustomerDashboardRepository(createOrderStore());
}

/** Reads the configured polling interval and falls back if it is outside one to sixty seconds. */
export function orderRefreshInterval() {
  const parsed = Number(process.env.ORDER_REFRESH_INTERVAL_MS ?? 5000);
  return Number.isSafeInteger(parsed) && parsed >= 1000 && parsed <= 60_000 ? parsed : 5000;
}
