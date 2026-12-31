/** @module customers */
import { Prisma } from "@prisma/client";
import type { CustomerMasterRow, CustomerMasterOption } from "@/application/dto/customer-master";
import type { CustomerMasterReader } from "@/application/interfaces/customer-master-reader";
import type {
  CustomerMasterQuery,
  CustomerMasterOptionsQuery,
} from "@/application/validation/customer-master";
import type { GridPage } from "@/types/data-grid";
import type { CatalogReadSql } from "./catalog-management-reader";
import { gridContains } from "./grid-search";
import { CustomerStatus } from "@/domain/entities/status";

const sql = Prisma.sql;
const sorts = { name: sql`c.name`, code: sql`c.code`, id: sql`c.id`, statusId: sql`c.status_id` };

/** Expected-state projection is also used by the guarded SQL update procedure. */
const expectedState = sql`CONVERT(varchar(64),HASHBYTES('SHA2_256',(SELECT c.id,c.code,c.name,c.business_name,c.mobile,c.type,c.[group],c.status_id,c.price_list_id,link.linked FOR JSON PATH,INCLUDE_NULL_VALUES,WITHOUT_ARRAY_WRAPPER)),2)`;

/**
 * Restricted SQL Server reads of existing Customer columns; all filtering and paging execute in SQL.
 * @serviceId customer-master-001
 */
export class SqlServerCustomerMasterReader implements CustomerMasterReader {
  /** Receives the existing restricted runtime query port. */
  constructor(private readonly client: CatalogReadSql) {}

  /** @inheritDoc */
  async read(query: CustomerMasterQuery): Promise<GridPage<CustomerMasterRow>> {
    const { page, pageSize, search, sortBy, sortOrder, statusId } = query;
    const match = gridContains(search);
    const status = statusId ? sql`AND c.status_id=${Number(statusId)}` : Prisma.empty;
    const predicate = sql`WHERE (${search} = N'' OR c.name LIKE ${match} ESCAPE '~' OR c.business_name LIKE ${match} ESCAPE '~' OR c.code COLLATE Latin1_General_100_CI_AS_SC LIKE ${match} ESCAPE '~' OR c.mobile LIKE ${match} ESCAPE '~' OR c.[group] LIKE ${match} ESCAPE '~') ${status}`;
    const source = sql`FROM dbo.customers c JOIN dbo.price_lists p ON p.id=c.price_list_id`;
    const direction = sortOrder === "asc" ? sql`ASC` : sql`DESC`;
    const tie = sortBy === "id" ? Prisma.empty : sql`,c.id ASC`;
    const [rows, totals] = await Promise.all([
      this.client.$queryRaw<(Omit<CustomerMasterRow, "statusId"> & { statusId: number })[]>(
        sql`SELECT c.id,c.code,c.name,c.business_name AS businessName,c.mobile,c.type,c.[group],c.price_list_id AS priceListId,p.code AS priceListCode,c.status_id AS statusId,link.linked,${expectedState} AS expectedState ${source} CROSS APPLY(SELECT CONVERT(bit,CASE WHEN EXISTS(SELECT 1 FROM dbo.users u WHERE u.customer_id=c.id) THEN 1 ELSE 0 END) AS linked) link ${predicate} ORDER BY ${sorts[sortBy]} ${direction}${tie} OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`,
      ),
      this.client.$queryRaw<{ total: number }[]>(
        sql`SELECT COUNT(*) AS total ${source} ${predicate}`,
      ),
    ]);
    const total = totals[0]?.total ?? 0;
    return {
      items: rows.map((row) => ({ ...row, statusId: CustomerStatus.fromId(row.statusId).id })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /** @inheritDoc */
  async options(query: CustomerMasterOptionsQuery): Promise<GridPage<CustomerMasterOption>> {
    const { page, pageSize, search, kind, sortOrder } = query;
    const source =
      kind === "groups"
        ? sql`(SELECT DISTINCT [group] COLLATE Latin1_General_100_BIN2 AS value,[group] COLLATE Latin1_General_100_BIN2 AS label FROM dbo.customers) options`
        : sql`(SELECT CONVERT(nvarchar(16),id) AS value,code AS label FROM dbo.price_lists) options`;
    const match = gridContains(search);
    const predicate = sql`WHERE label COLLATE Latin1_General_100_CI_AS_SC LIKE ${match} ESCAPE '~'`;
    const direction = sortOrder === "asc" ? sql`ASC` : sql`DESC`;
    const [items, totals] = await Promise.all([
      this.client.$queryRaw<CustomerMasterOption[]>(
        sql`SELECT value,label FROM ${source} ${predicate} ORDER BY label ${direction},value ASC OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY`,
      ),
      this.client.$queryRaw<{ total: number }[]>(
        sql`SELECT COUNT(*) AS total FROM ${source} ${predicate}`,
      ),
    ]);
    const total = totals[0]?.total ?? 0;
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }
}
