import "server-only";

import { CustomerStatus } from "@/domain/entities/status";
import { Prisma } from "@prisma/client";
import type { CatalogContext, CatalogQuery } from "@/application/dto/catalog";
import type { ProductSort } from "@/application/dto/orders";
import { OrderError } from "@/domain/errors/order-error";
import { normalizeBusinessText } from "@/lib/business-text.mjs";
import { gridContains } from "./grid-search";
import type { Locale } from "@/lib/preferences";
import {
  sqlLocalizedTitle,
  sqlTitleMatches,
  sqlTitleRelevance,
  titleCollations,
} from "./localized-title";

const persianTitles = [Prisma.sql`p.title_fa`, Prisma.sql`v.title_fa`, Prisma.sql`c.title_fa`];
const englishTitles = [Prisma.sql`p.title_en`, Prisma.sql`v.title_en`, Prisma.sql`c.title_en`];
const unitTitles = { fa: Prisma.sql`u.title_fa`, en: Prisma.sql`u.title_en` };

/** Checks a unit title without expanding the result to multiple rows per variant. */
function unitTitleMatch(
  locale: Locale,
  search: string,
  language: keyof typeof unitTitles,
  match?: Parameters<typeof sqlTitleMatches>[3],
) {
  return Prisma.sql`EXISTS (
    SELECT 1 FROM dbo.variant_units search_unit
    JOIN dbo.units u ON u.id = search_unit.unit_id
    WHERE search_unit.variant_id = v.id AND ${sqlTitleMatches(unitTitles[language], search, locale, match)}
  )`;
}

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
  locale?: Locale,
) {
  const { filters, search, sortBy, sortOrder, page, pageSize } = query;
  const titleSearch = query.titleSearch ?? search;
  const customerId = "customerId" in context ? context.customerId : null;
  const sellerId = "sellerId" in context ? context.sellerId : null;
  const customer =
    customerId === null
      ? null
      : await transaction.customer.findFirst({
          where: { id: customerId, statusId: CustomerStatus.ACTIVE.id },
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
  if (query.productId !== undefined) terms.push(Prisma.sql`v.product_id = ${query.productId}`);
  if (search) {
    const pattern = gridContains(search);
    const legacySearch = Prisma.sql`(
      p.name COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
      v.name COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
      v.sku COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
      v.barcode COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~')`;
    if (!locale) terms.push(legacySearch);
    else {
      const titles = [...persianTitles, ...englishTitles];
      terms.push(
        Prisma.sql`(${legacySearch} OR ${Prisma.join(
          titles.map((column) => sqlTitleMatches(column, titleSearch, locale)),
          " OR ",
        )} OR ${unitTitleMatch(locale, titleSearch, "fa")}
           OR ${unitTitleMatch(locale, titleSearch, "en")})`,
      );
    }
  }
  if (filters.category) {
    const category = filters.category;
    if (legacyCategory) {
      const label = normalizeBusinessText(category);
      terms.push(
        locale
          ? Prisma.sql`(c.code = ${category} OR (
            c.label COLLATE Latin1_General_100_CI_AS_SC = ${label}
            AND NOT EXISTS (SELECT 1 FROM dbo.product_categories by_code WHERE by_code.code = ${category})
          ))`
          : Prisma.sql`c.label COLLATE Latin1_General_100_CI_AS_SC = ${label}`,
      );
    } else if (filters.categoryScope === "descendants") {
      terms.push(Prisma.sql`EXISTS (
        SELECT 1 FROM dbo.product_categories root
        WHERE root.code = ${category} AND c.hierarchy_path.IsDescendantOf(root.hierarchy_path) = 1)`);
    } else {
      terms.push(Prisma.sql`c.code = ${category}`);
    }
  }
  if (filters.variant) {
    const variant = Prisma.sql`v.name COLLATE Latin1_General_100_CI_AS_SC LIKE ${gridContains(filters.variant)} ESCAPE '~'`;
    terms.push(
      locale
        ? Prisma.sql`(${variant} OR
      ${sqlTitleMatches(Prisma.sql`v.title_fa`, filters.variant, locale)} OR
      ${sqlTitleMatches(Prisma.sql`v.title_en`, filters.variant, locale)})`
        : variant,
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
  const rankedPrice = Prisma.sql`CROSS APPLY (
      SELECT TOP (1) pp.amount
      FROM dbo.variant_units vu
      JOIN dbo.product_prices pp ON pp.variant_id = vu.variant_id AND pp.unit_id = vu.unit_id
      WHERE vu.variant_id = v.id AND (pp.customer_id = ${customerId} OR pp.price_list_id = ${priceListId})
      ORDER BY vu.id, CASE WHEN pp.customer_id IS NULL THEN 1 ELSE 0 END
    ) price`;
  const stockTotals = Prisma.sql`CROSS APPLY (
      SELECT COALESCE(SUM(a.remaining), 0) AS remaining
      FROM dbo.inventory_batches b JOIN dbo.seller_allocations a ON a.batch_id = b.id
      WHERE b.variant_id = v.id AND b.received_at <= ${at} AND
        (b.expires_at IS NULL OR b.expires_at > ${at}) AND a.remaining > 0 ${sellerScope}
    ) stock`;
  const candidateRows = (needsStock: boolean) => Prisma.sql`
      FROM dbo.product_variants v
      JOIN dbo.products p ON p.id = v.product_id
      JOIN dbo.product_categories c ON c.id = p.category_id
      ${rankedPrice}
      ${needsStock ? stockTotals : Prisma.empty}
      WHERE ${Prisma.join(terms, " AND ")}`;
  const filtersStock = Boolean(filters.availability);
  const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const sort =
    locale && sortBy === "name"
      ? Prisma.sql`${sqlLocalizedTitle(locale, Prisma.sql`p.title_fa`, Prisma.sql`p.title_en`, Prisma.sql`p.name`)} COLLATE ${titleCollations[locale]}`
      : locale && sortBy === "category"
        ? Prisma.sql`${sqlLocalizedTitle(locale, Prisma.sql`c.title_fa`, Prisma.sql`c.title_en`, Prisma.sql`c.label`)} COLLATE ${titleCollations[locale]}`
        : sorts[sortBy];
  const relevance =
    locale && titleSearch && sortBy === "name" && sortOrder === "asc"
      ? Prisma.sql`${sqlTitleRelevance(
          persianTitles,
          englishTitles,
          titleSearch,
          locale,
          (language, match) => unitTitleMatch(locale, titleSearch, language, match),
        )} ASC,`
      : Prisma.empty;
  const [count] = await transaction.$queryRaw<
    { total: number }[]
  >`SELECT COUNT(*) AS total ${candidateRows(filtersStock)};`;
  const ids = await transaction.$queryRaw<{ id: number }[]>`
    SELECT v.id ${candidateRows(filtersStock || sortBy === "stock")}
    ORDER BY ${relevance} ${sort} ${direction}, v.id ASC
    OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;`;
  return { ids: ids.map(({ id }) => id), total: count.total };
}
