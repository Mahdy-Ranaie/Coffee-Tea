/** @module inventory */
import { Prisma } from "@prisma/client";
import type {
  InventoryReadRow,
  InventoryReadView,
  InventoryJournalRow,
} from "@/application/dto/inventory-read";
import type {
  InventoryReader,
  InventoryReadScope,
} from "@/application/interfaces/inventory-reader";
import type { InventoryReadQuery } from "@/application/validation/inventory-read";
import type { CatalogReadSql } from "./catalog-management-reader";
import { AuthorizationError } from "@/application/services/authorization-service";
import { gridContains } from "./grid-search";
import type { Locale } from "@/lib/preferences";
import { sqlLocalizedTitle, sqlTitlePairMatches } from "./localized-title";

const sql = Prisma.sql;
const empty = Prisma.empty;
const variantJoin = sql`JOIN dbo.units u ON u.id=v.base_unit_id JOIN dbo.products p ON p.id=v.product_id`;

/**
 * SQL Server projected inventory reads; all detail and counts use the same scoped SQL predicate.
 * @serviceId inv-read-001
 */
export class SqlServerInventoryReader implements InventoryReader {
  /** Receives the existing restricted runtime read port. */
  constructor(
    private readonly client: CatalogReadSql,
    private readonly locale?: Locale,
    private readonly batchAvailable = false,
    private readonly baselineComplete = false,
  ) {}

  /** @inheritDoc */
  async list(view: InventoryReadView, query: InventoryReadQuery, scope: InventoryReadScope) {
    const at = new Date();
    const title = this.locale
      ? sqlLocalizedTitle(this.locale, sql`v.title_fa`, sql`v.title_en`, sql`v.name`)
      : sql`v.name`;
    const variantFields = sql`v.id AS variantId, v.sku, ${title} AS variant, u.code AS baseUnit ${scope.adjustments && (view === "batches" || view === "allocations") ? sql`,u.max_decimals AS maxDecimals` : empty}`;
    const allocationScope =
      scope.sellerId === null ? empty : sql`AND a.seller_id=${scope.sellerId}`;
    const eligible = sql`b.received_at<=${at} AND (b.expires_at IS NULL OR b.expires_at>${at}) AND a.remaining>0`;
    const batchFrom = sql`FROM dbo.inventory_batches b JOIN dbo.product_variants v ON v.id=b.variant_id ${variantJoin}`;
    const dateFields = sql`CONVERT(varchar(33),b.received_at,126)+'Z' AS receivedAt,
      CASE WHEN b.expires_at IS NULL THEN NULL ELSE CONVERT(varchar(33),b.expires_at,126)+'Z' END AS expiresAt`;
    const batchCost = scope.costs
      ? sql`, CONVERT(varchar(20),b.cost_per_base_unit) AS unitCost`
      : empty;
    const terms: Prisma.Sql[] = [];
    if (query.variantId !== undefined) terms.push(sql`v.id=${query.variantId}`);
    if (query.search) {
      const pattern = gridContains(query.search);
      const titles = this.locale
        ? sql` OR ${sqlTitlePairMatches(sql`v.title_fa`, sql`v.title_en`, query.search, this.locale)}`
        : empty;
      terms.push(
        sql`(v.sku LIKE ${pattern} ESCAPE '~' OR v.name LIKE ${pattern} ESCAPE '~'${titles})`,
      );
    }
    let from: Prisma.Sql;
    let select: Prisma.Sql;
    let id: Prisma.Sql;
    switch (view) {
      case "stock": {
        id = sql`v.id`;
        from = sql`FROM dbo.product_variants v ${variantJoin}
          OUTER APPLY (SELECT SUM(a.remaining) AS physical,
            SUM(CASE WHEN ${eligible} THEN a.remaining ELSE CONVERT(decimal(19,6),0) END) AS eligible
            FROM dbo.inventory_batches b JOIN dbo.seller_allocations a ON a.batch_id=b.id
            WHERE b.variant_id=v.id ${allocationScope}) balances`;
        if (scope.sellerId !== null)
          terms.push(sql`((p.active=1 AND v.active=1) OR balances.physical IS NOT NULL)`);
        const knownShop =
          scope.sellerId === null
            ? sql`CASE WHEN COALESCE(balances.eligible,0)>0 THEN 1 ELSE 0 END`
            : sql`CASE WHEN EXISTS(SELECT 1 FROM dbo.inventory_batches b JOIN dbo.seller_allocations a ON a.batch_id=b.id WHERE b.variant_id=v.id AND ${eligible}) THEN 1 ELSE 0 END`;
        if (this.batchAvailable && this.baselineComplete) {
          from = sql`${from} OUTER APPLY (SELECT SUM(c.remaining) AS physical,SUM(CASE WHEN b.received_at<=${at} AND (b.expires_at IS NULL OR b.expires_at>${at}) THEN c.remaining ELSE CONVERT(decimal(19,6),0) END) AS eligible FROM dbo.inventory_batches b JOIN dbo.central_batch_balances c ON c.batch_id=b.id WHERE b.variant_id=v.id) central`;
        }
        const complete = this.batchAvailable && this.baselineComplete;
        const centralFields =
          complete && scope.sellerId === null
            ? sql`CONVERT(varchar(60),COALESCE(central.physical,0)) AS centralPhysical, CONVERT(varchar(60),COALESCE(central.eligible,0)) AS centralEligible, CONVERT(varchar(60),CONVERT(decimal(37,6),COALESCE(central.physical,0))+CONVERT(decimal(37,6),COALESCE(balances.physical,0))) AS shopPhysical, CONVERT(varchar(60),CONVERT(decimal(37,6),COALESCE(central.eligible,0))+CONVERT(decimal(37,6),COALESCE(balances.eligible,0))) AS shopEligible`
            : sql`CAST(NULL AS decimal(19,6)) AS centralPhysical`;
        const shop = complete
          ? sql`CONVERT(bit,CASE WHEN COALESCE(central.eligible,0)>0 OR (${knownShop})=1 THEN 1 ELSE 0 END)`
          : sql`CAST(NULL AS bit)`;
        select = sql`v.id, ${variantFields}, CONVERT(varchar(60),COALESCE(balances.physical,0)) AS physical,
          CONVERT(varchar(60),COALESCE(balances.eligible,0)) AS eligible, ${centralFields}, ${shop} AS shopAvailable, CONVERT(bit,${knownShop}) AS recordedShopHasEligibleStock`;
        break;
      }
      case "batches":
        id = sql`b.id`;
        from = batchFrom;
        if (scope.sellerId !== null)
          terms.push(
            sql`EXISTS(SELECT 1 FROM dbo.seller_allocations a WHERE a.batch_id=b.id ${allocationScope})`,
          );
        {
          const provenance = this.batchAvailable
            ? sql`b.batch_number AS batchNumber,b.supplier_id AS supplierId,CONVERT(varchar(10),b.purchase_date,23) AS purchaseDate`
            : sql`CAST(NULL AS nvarchar(60)) AS batchNumber,CAST(NULL AS int) AS supplierId,CAST(NULL AS date) AS purchaseDate`;
          const central = this.batchAvailable && scope.sellerId === null;
          if (central)
            from = sql`${from} LEFT JOIN dbo.central_batch_balances c ON c.batch_id=b.id`;
          select = sql`b.id,${variantFields},${dateFields},${provenance}${central ? sql`,CONVERT(varchar(60),c.remaining) AS centralPhysical ${scope.adjustments ? sql`,CONVERT(varchar(20),c.version) AS balanceVersion` : empty}` : empty} ${batchCost}`;
        }
        break;
      case "allocations":
        id = sql`a.id`;
        from = sql`${batchFrom} JOIN dbo.seller_allocations a ON a.batch_id=b.id JOIN dbo.users s ON s.id=a.seller_id`;
        if (scope.sellerId !== null) terms.push(sql`a.seller_id=${scope.sellerId}`);
        select = sql`a.id, ${variantFields}, b.id AS batchId, a.seller_id AS sellerId, s.name AS seller,
          CONVERT(varchar(60),a.remaining) AS physical,
          CONVERT(varchar(60),CASE WHEN ${eligible} THEN a.remaining ELSE CONVERT(decimal(19,6),0) END) AS eligible ${scope.adjustments ? sql`,CONVERT(varchar(20),a.version) AS balanceVersion` : empty} ${batchCost}`;
        break;
      case "movements":
        id = sql`m.id`;
        from = sql`FROM dbo.inventory_movements m JOIN dbo.product_variants v ON v.id=m.variant_id ${variantJoin} JOIN dbo.users s ON s.id=m.seller_id`;
        if (scope.sellerId !== null) terms.push(sql`m.seller_id=${scope.sellerId}`);
        select = sql`m.id, ${variantFields}, m.batch_id AS batchId, m.seller_id AS sellerId, s.name AS seller,
          m.order_id AS orderId, CONVERT(varchar(60),m.quantity) AS quantity,
          CONVERT(varchar(33),m.occurred_at,126)+'Z' AS occurredAt ${scope.costs ? sql`, CONVERT(varchar(20),m.unit_cost) AS unitCost, CONVERT(varchar(20),m.cost) AS cost` : empty}`;
        break;
    }
    const where = terms.length ? sql`WHERE ${Prisma.join(terms, " AND ")}` : empty;
    const sort = query.sortBy === "sku" ? sql`v.sku` : id;
    const direction = query.sortOrder === "desc" ? sql`DESC` : sql`ASC`;
    const tie = query.sortBy === "sku" ? sql`, ${id} ASC` : empty;
    const [items, totals] = await Promise.all([
      this.client.$queryRaw<InventoryReadRow[]>(
        sql`SELECT ${select} ${from} ${where} ORDER BY ${sort} ${direction}${tie} OFFSET ${(query.page - 1) * query.pageSize} ROWS FETCH NEXT ${query.pageSize} ROWS ONLY`,
      ),
      this.client.$queryRaw<{ total: number }[]>(sql`SELECT COUNT(*) AS total ${from} ${where}`),
    ]);
    const total = totals[0]?.total ?? 0;
    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
      scope: scope.sellerId === null ? ("all" as const) : ("own" as const),
      centralStatus:
        this.batchAvailable && this.baselineComplete
          ? ("reconciled" as const)
          : ("unreconciled" as const),
      openingAvailable: this.batchAvailable,
    };
  }
  /** @inheritDoc */
  async listJournal(query: InventoryReadQuery, scope: InventoryReadScope) {
    if (scope.sellerId !== null) throw new AuthorizationError("FORBIDDEN");
    if (!this.batchAvailable) throw new AuthorizationError("UNAVAILABLE");
    const title = this.locale
      ? sqlLocalizedTitle(this.locale, sql`v.title_fa`, sql`v.title_en`, sql`v.name`)
      : sql`v.name`;
    const from = sql`FROM dbo.inventory_stock_postings j JOIN dbo.inventory_stock_operations o ON o.id=j.operation_id JOIN dbo.authorization_audit aa ON aa.id=o.audit_id LEFT JOIN dbo.seller_allocations a ON a.id=j.seller_allocation_id JOIN dbo.inventory_batches b ON b.id=COALESCE(j.central_batch_id,a.batch_id) JOIN dbo.product_variants v ON v.id=b.variant_id JOIN dbo.units u ON u.id=v.base_unit_id`;
    const terms: Prisma.Sql[] = [];
    if (query.variantId !== undefined) terms.push(sql`v.id=${query.variantId}`);
    if (query.search) {
      const pattern = gridContains(query.search);
      const titles = this.locale
        ? sql` OR ${sqlTitlePairMatches(sql`v.title_fa`, sql`v.title_en`, query.search, this.locale)}`
        : empty;
      terms.push(
        sql`(v.sku LIKE ${pattern} ESCAPE '~' OR v.name LIKE ${pattern} ESCAPE '~'${titles})`,
      );
    }
    const where = terms.length ? sql`WHERE ${Prisma.join(terms, " AND ")}` : empty;
    const sort = query.sortBy === "sku" ? sql`v.sku` : sql`j.id`;
    const direction = query.sortOrder === "desc" ? sql`DESC` : sql`ASC`;
    const tie = query.sortBy === "sku" ? sql`,j.id ASC` : empty;
    const [items, totals] = await Promise.all([
      this.client.$queryRaw<InventoryJournalRow[]>(
        sql`SELECT j.id,o.id AS operationId,o.kind,JSON_VALUE(CASE WHEN ISJSON(aa.safe_delta)=1 THEN aa.safe_delta ELSE N'{}' END,'$.adjustment') AS adjustment,j.direction,o.evidence,CONVERT(varchar(10),o.counted_on,23) AS countedOn,v.id AS variantId,v.sku,${title} AS variant,u.code AS baseUnit,b.id AS batchId,a.seller_id AS sellerId,CONVERT(varchar(60),j.quantity) AS quantity,CONVERT(varchar(33),o.occurred_at,126)+'Z' AS occurredAt ${scope.costs ? sql`,CONVERT(varchar(20),j.unit_cost) AS unitCost,CONVERT(varchar(20),j.cost) AS cost` : empty} ${from} ${where} ORDER BY ${sort} ${direction}${tie} OFFSET ${(query.page - 1) * query.pageSize} ROWS FETCH NEXT ${query.pageSize} ROWS ONLY`,
      ),
      this.client.$queryRaw<{ total: number }[]>(sql`SELECT COUNT(*) AS total ${from} ${where}`),
    ]);
    const total = totals[0]?.total ?? 0;
    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize),
    };
  }
}
