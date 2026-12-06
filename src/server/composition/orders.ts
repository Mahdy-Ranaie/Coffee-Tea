import "server-only";

import { getLocalizedTitleLocale } from "./preferences";
import type { Locale } from "@/lib/preferences";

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
import type { PrismaClient } from "@prisma/client";
import { SqlServerOrderCatalog } from "@/infrastructure/persistence/repositories/sql-server/order-catalog";
import { SqlServerOrderReader } from "@/infrastructure/persistence/repositories/sql-server/order-reader";
import { SqlOrderUnitOfWork } from "@/infrastructure/persistence/unit-of-work/sql-order-unit-of-work";
import { AuthorizationDirectory } from "@/application/services/authorization-directory";
import { AuthorizationService } from "@/application/services/authorization-service";
import { SqlServerAccountTypeRepository } from "@/infrastructure/persistence/repositories/sql-server/account-type-repository";
import { SqlServerAuthorizationReader } from "@/infrastructure/persistence/repositories/sql-server/authorization-reader";
import { SqlServerCustomerDashboardRepository } from "@/infrastructure/persistence/repositories/sql-server/customer-dashboard-repository";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";
import { getIsolatedRuntimeSql } from "./isolated-sql-server";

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

/**
 * Composes order routes from the verified runtime client. Callers must use
 * the SQL-backed authentication and authorization context for route cutover.
 */
export function createSqlOrderService(client: PrismaClient, locale?: Locale) {
  const reader = new SqlServerAuthorizationReader(client, new Set());
  const directory = new AuthorizationDirectory(new SqlServerAccountTypeRepository(client));
  const authorization = new AuthorizationService(reader, directory);
  return new OrderService(
    (ownerId) =>
      new SqlServerOrderReader(client, ownerId, getShopTimeZone(), () =>
        authorization.eligibleAccounts("order.create"),
      ),
    new SqlServerOrderCatalog(client, nowUtc, locale),
    new SqlOrderUnitOfWork(client),
    new OrderPricingService(),
    nowUtc,
  );
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Binds all catalog audiences to the shared product and order catalog adapter. */
export async function createProductCatalogService() {
  const repository = isolatedSqlSelected()
    ? new SqlServerOrderCatalog(
        await getIsolatedRuntimeSql(),
        nowUtc,
        await getLocalizedTitleLocale(),
      )
    : new JsonOrderCatalogRepository(createOrderStore(), nowUtc);
  return new ProductCatalogService(repository, process.env.PUBLIC_CATALOG_PRICE_LIST ?? "retail");
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Binds order ports to a shared runtime snapshot store and the configured shop clock. */
export async function createOrderService() {
  if (isolatedSqlSelected())
    return createSqlOrderService(await getIsolatedRuntimeSql(), await getLocalizedTitleLocale());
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
export async function createCustomerDashboardRepository() {
  if (isolatedSqlSelected())
    return new SqlServerCustomerDashboardRepository(await getIsolatedRuntimeSql());
  return new JsonCustomerDashboardRepository(createOrderStore());
}

/** Reads the configured polling interval and falls back if it is outside one to sixty seconds. */
export function orderRefreshInterval() {
  const parsed = Number(process.env.ORDER_REFRESH_INTERVAL_MS ?? 5000);
  return Number.isSafeInteger(parsed) && parsed >= 1000 && parsed <= 60_000 ? parsed : 5000;
}
