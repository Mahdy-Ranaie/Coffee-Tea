import "server-only";
import { SqlServerInventoryReader } from "@/infrastructure/persistence/repositories/sql-server/inventory-reader";
import { AuthorizationError } from "@/application/services/authorization-service";
import { restrictedPrimaryRuntimeConfigured } from "@/server/config/restricted-runtime";
import { getIsolatedRuntimeSql } from "./isolated-sql-server";
import { getLocalizedTitleLocale } from "./preferences";

/** Fails closed until the existing runtime and guarded-writer configurations resolve to distinct restricted identities. No connection is attempted here. */
export function inventoryReadConfigured(): boolean {
  return restrictedPrimaryRuntimeConfigured();
}

/** Composes Inventory's read port only through the verified restricted runtime pool. */
export async function createInventoryReader() {
  if (!inventoryReadConfigured()) throw new AuthorizationError("UNAVAILABLE");
  const [client, locale] = await Promise.all([getIsolatedRuntimeSql(), getLocalizedTitleLocale()]);
  const [capability] = await client.$queryRaw<
    { available: boolean }[]
  >`SELECT CONVERT(bit,CASE WHEN OBJECT_ID(N'dbo.central_batch_balances',N'U') IS NOT NULL AND OBJECT_ID(N'dbo.inventory_stock_operations',N'U') IS NOT NULL AND HAS_PERMS_BY_NAME(N'dbo.central_batch_balances',N'OBJECT',N'SELECT')=1 AND HAS_PERMS_BY_NAME(N'dbo.inventory_stock_operations',N'OBJECT',N'SELECT')=1 THEN 1 ELSE 0 END) AS available`;
  const available = capability?.available === true;
  const complete = available
    ? (
        await client.$queryRaw<
          { complete: boolean }[]
        >`SELECT CONVERT(bit,CASE WHEN EXISTS(SELECT 1 FROM dbo.inventory_stock_operations WHERE kind=N'BASELINE_COMPLETE') THEN 1 ELSE 0 END) AS complete`
      )[0]?.complete === true
    : false;
  return new SqlServerInventoryReader(client, locale, available, complete);
}
