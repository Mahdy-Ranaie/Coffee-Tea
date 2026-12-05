import "server-only";

import { Prisma } from "@prisma/client";
import type { CatalogContext, CatalogQuery } from "@/application/dto/catalog";
import type { ProductSort } from "@/application/dto/orders";
import { OrderError } from "@/domain/errors/order-error";
import { gridContains } from "./grid-search";

const sorts: Record<ProductSort, Prisma.Sql> = {
  name: Prisma.sql`p.name COLLATE Latin1_General_100_CI_AI_SC`,
  sku: Prisma.sql`v.sku COLLATE Latin1_General_100_CI_AI_SC`,
  category: Prisma.sql`c.label COLLATE Latin1_General_100_CI_AI_SC`,
  price: Prisma.sql`price.amount`,
  stock: Prisma.sql`stock.remaining`,
};

/**
 * Counts and pages sellable variants in SQL using the selected audience's first priced
 * selling unit and eligible allocations. The caller hydrates these IDs on the same transaction.
 * An ineligible customer raises the same domain error as the order pricing service.
 */
export async function readSqlCatalogPage(
  transaction: Prisma.TransactionClient,
  context: CatalogContext,
  query: CatalogQuery,
  at: Date,
  legacyCategory: boolean,
) {
  const { filters, search, sortBy, sortOrder, page, pageSize } = query;
  const customerId = "customerId" in context ? context.customerId : null;
  const sellerId = "sellerId" in context ? context.sellerId : null;
  const customer =
    customerId === null
      ? null
      : await transaction.customer.findFirst({
          where: { id: customerId, active: true },
          select: { priceListId: true },
        });
  if ("customerId" in context && !customer) throw new OrderError("INVALID_INPUT", "customerId");
  const list =
    "priceList" in context
      ? await transaction.priceList.findUnique({
          where: { code: context.priceList },
          select: { id: true },
        })
      : null;
  const priceListId = customer?.priceListId ?? list?.id ?? null;

  const terms = [Prisma.sql`v.active = 1 AND p.active = 1`];
  if (sellerId === null) terms.push(Prisma.sql`p.published = 1`);
  if (search) {
    const pattern = gridContains(search);
    terms.push(Prisma.sql`(
      p.name COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
      v.name COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
      v.sku COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
      v.barcode COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~')`);
  }
  if (filters.category) {
    const category = filters.category;
    if (legacyCategory) {
      terms.push(Prisma.sql`c.label COLLATE Latin1_General_100_BIN2 = ${category}`);
    } else if (filters.categoryScope === "descendants") {
      terms.push(Prisma.sql`EXISTS (
        SELECT 1 FROM dbo.product_categories root
        WHERE root.code = ${category} AND c.hierarchy_path.IsDescendantOf(root.hierarchy_path) = 1)`);
    } else {
      terms.push(Prisma.sql`c.code = ${category}`);
    }
  }
  if (filters.variant) {
    terms.push(
      Prisma.sql`v.name COLLATE Latin1_General_100_CI_AS_SC LIKE ${gridContains(filters.variant)} ESCAPE '~'`,
    );
  }
  if (filters.availability) {
    terms.push(
      filters.availability === "available"
        ? Prisma.sql`stock.remaining > 0`
        : Prisma.sql`stock.remaining = 0`,
    );
  }
  if (filters.minPrice) terms.push(Prisma.sql`price.amount >= ${BigInt(filters.minPrice)}`);
  if (filters.maxPrice) terms.push(Prisma.sql`price.amount <= ${BigInt(filters.maxPrice)}`);

  const sellerScope = sellerId === null ? Prisma.empty : Prisma.sql`AND a.seller_id = ${sellerId}`;
  const rows = Prisma.sql`
    FROM dbo.product_variants v
    JOIN dbo.products p ON p.id = v.product_id
    JOIN dbo.product_categories c ON c.id = p.category_id
    CROSS APPLY (
      SELECT TOP (1) pp.amount
      FROM dbo.variant_units vu
      JOIN dbo.product_prices pp ON pp.variant_id = vu.variant_id AND pp.unit_id = vu.unit_id
      WHERE vu.variant_id = v.id AND (pp.customer_id = ${customerId} OR pp.price_list_id = ${priceListId})
      ORDER BY vu.id, CASE WHEN pp.customer_id IS NULL THEN 1 ELSE 0 END
    ) price
    CROSS APPLY (
      SELECT COALESCE(SUM(a.remaining), 0) AS remaining
      FROM dbo.inventory_batches b JOIN dbo.seller_allocations a ON a.batch_id = b.id
      WHERE b.variant_id = v.id AND b.received_at <= ${at} AND
        (b.expires_at IS NULL OR b.expires_at > ${at}) AND a.remaining > 0 ${sellerScope}
    ) stock
    WHERE ${Prisma.join(terms, " AND ")}`;
  const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const [count] = await transaction.$queryRaw<
    { total: number }[]
  >`SELECT COUNT(*) AS total ${rows};`;
  const ids = await transaction.$queryRaw<{ id: number }[]>`
    SELECT v.id ${rows}
    ORDER BY ${sorts[sortBy]} ${direction}, v.id ASC
    OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;`;
  return { ids: ids.map(({ id }) => id), total: count.total };
}
