import "server-only";

import type { CatalogManagementReader } from "@/application/interfaces/catalog-management-reader";
import { SqlServerCatalogManagementReader } from "@/infrastructure/persistence/repositories/sql-server/catalog-management-reader";
import { getIsolatedRuntimeSql } from "./isolated-sql-server";
import { getLocalizedTitleLocale, getPreferences } from "./preferences";
import { productLifecycleWritesEnabled } from "@/server/config/product-variant-writes";

/** Provides one request's management reader using the verified shared SQL Server pool. */
export async function createCatalogManagementReader(
  supplierTitles = false,
): Promise<CatalogManagementReader> {
  const [client, locale] = await Promise.all([
    getIsolatedRuntimeSql(),
    supplierTitles ? getPreferences().then(({ locale }) => locale) : getLocalizedTitleLocale(),
  ]);
  return new SqlServerCatalogManagementReader(client, locale, productLifecycleWritesEnabled());
}
