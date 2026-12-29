import "server-only";
import { CustomerStatus } from "@/domain/entities/status";

import { Prisma, type Customer, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { CatalogContext, CatalogQuery } from "@/application/dto/catalog";
import type { CustomerQuery, ProductQuery } from "@/application/dto/orders";
import { customerOption, OrderCatalogReader } from "../generic/order-catalog-reader";
import { readSqlCatalogPage } from "./catalog-page";
import { gridContains } from "./grid-search";
import { selectLocalizedTitleFields } from "./localized-title";
import { readSqlOrderPricingContext } from "./order-pricing-context";
import { normalizeBusinessText } from "@/lib/business-text.mjs";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import type { Locale } from "@/lib/preferences";

const customerType = z.enum(["individual", "business"]);
const customerColumns = {
  id: true,
  code: true,
  name: true,
  type: true,
  group: true,
  businessName: true,
  debt: true,
  creditLimit: true,
  offerBps: true,
} as const satisfies Prisma.CustomerSelect;
const customerSorts = {
  code: Prisma.sql`code COLLATE Latin1_General_100_CI_AI_SC`,
  name: Prisma.sql`name COLLATE Latin1_General_100_CI_AI_SC`,
  type: Prisma.sql`type COLLATE Latin1_General_100_CI_AI_SC`,
  group: Prisma.sql`[group] COLLATE Latin1_General_100_CI_AI_SC`,
  debt: Prisma.sql`debt`,
};

/** Reuses the customer projection with SQL Server's exact integer values. */
function projectCustomer(row: Pick<Customer, keyof typeof customerColumns>) {
  return customerOption({
    ...row,
    type: customerType.parse(row.type),
    businessName: row.businessName ?? undefined,
    debt: String(row.debt),
    creditLimit: String(row.creditLimit),
  });
}

/** Supplies bounded relational reads for the shared order and catalog contracts. */
export class SqlServerOrderCatalog extends OrderCatalogReader {
  /** Receives the verified runtime Prisma client and current shop clock. */
  constructor(
    private readonly client: PrismaClient,
    private readonly clock: () => string,
    private readonly locale?: Locale,
  ) {
    super(
      () => client.$transaction(readSqlOrderPricingContext, { isolationLevel: "Serializable" }),
      async () => {
        const categories = await client.category.findMany({
          select: {
            code: true,
            label: true,
            ...selectLocalizedTitleFields(locale),
            parentRef: { select: { code: true } },
          },
          orderBy: { id: "asc" },
        });
        return categories.map(({ code, label, parentRef, ...titles }) => ({
          code,
          label: locale ? resolveLocalizedTitle(locale, titles, label) : label,
          parent: parentRef?.code,
        }));
      },
      clock,
    );
  }

  /** @inheritDoc */
  override async findCustomers(query: CustomerQuery) {
    const { filters, search, sortBy, sortOrder, page, pageSize } = query;
    const terms = [Prisma.sql`status_id = ${CustomerStatus.ACTIVE.id}`];
    if (filters.type) terms.push(Prisma.sql`type = ${filters.type}`);
    if (filters.group) {
      terms.push(
        Prisma.sql`[group] COLLATE Latin1_General_100_CI_AS_SC = ${normalizeBusinessText(filters.group)}`,
      );
    }
    if (search) {
      const pattern = gridContains(search);
      terms.push(Prisma.sql`(
        name COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
        code COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
        business_name COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~' OR
        mobile COLLATE Latin1_General_100_CI_AS_SC LIKE ${pattern} ESCAPE '~')`);
    }
    const where = Prisma.join(terms, " AND ");
    const direction = sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    return this.client.$transaction(
      async (transaction) => {
        const [{ total }] = await transaction.$queryRaw<{ total: number }[]>`
        SELECT COUNT(*) AS total FROM dbo.customers WHERE ${where};`;
        const rows = await transaction.$queryRaw<Pick<Customer, keyof typeof customerColumns>[]>`
        SELECT id, code, name, type, [group], business_name AS businessName, debt,
          credit_limit AS creditLimit, offer_bps AS offerBps
        FROM dbo.customers WHERE ${where}
        ORDER BY ${customerSorts[sortBy]} ${direction}, id ASC
        OFFSET ${(page - 1) * pageSize} ROWS FETCH NEXT ${pageSize} ROWS ONLY;`;
        return {
          items: rows.map(projectCustomer),
          total,
          page,
          pageSize,
          totalPages: Math.ceil(total / pageSize),
        };
      },
      { isolationLevel: "Serializable" },
    );
  }

  /** @inheritDoc */
  override async getCustomer(id: number) {
    const row = await this.client.customer.findFirst({
      where: { id, statusId: CustomerStatus.ACTIVE.id },
      select: customerColumns,
    });
    return row ? projectCustomer(row) : null;
  }

  /** @inheritDoc */
  override async getProducts(customerId: number, sellerId: number, variantIds: number[]) {
    const context = { customerId, sellerId };
    const at = this.clock();
    return this.client.$transaction(
      async (transaction) => {
        const inputs = await readSqlOrderPricingContext(transaction, {
          ...context,
          variantIds,
          locale: this.locale,
        });
        return this.productOptions(context, undefined, inputs, at);
      },
      { isolationLevel: "Serializable" },
    );
  }

  /** @inheritDoc */
  override findProducts(customerId: number, sellerId: number, query: ProductQuery) {
    return this.findPage({ customerId, sellerId }, query, true);
  }

  /** @inheritDoc */
  override findCatalog(context: CatalogContext, query: CatalogQuery) {
    return this.findPage(context, query, false);
  }

  /** Uses stable category codes in localized selectors and retains legacy labels before rollout. */
  override async categories() {
    if (!this.locale) return super.categories();
    const categories = await this.catalogCategories();
    return categories.map(({ code, label }) => ({ value: code, label }));
  }

  /** Hydrates only the current SQL page using the existing unit price and stock projection. */
  private findPage(context: CatalogContext, query: CatalogQuery, legacyCategory: boolean) {
    const { page, pageSize } = query;
    const at = this.clock();
    return this.client.$transaction(
      async (transaction) => {
        const { ids, total } = await readSqlCatalogPage(
          transaction,
          context,
          query,
          new Date(at),
          legacyCategory,
          this.locale,
        );
        const items = ids.length ? await this.hydratePage(transaction, context, ids, at) : [];
        return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
      },
      { isolationLevel: "Serializable" },
    );
  }

  /** Preserves database order and fails closed if a selected variant cannot be projected. */
  private async hydratePage(
    transaction: Prisma.TransactionClient,
    context: CatalogContext,
    ids: number[],
    at: string,
  ) {
    const inputs = await readSqlOrderPricingContext(transaction, {
      variantIds: ids,
      locale: this.locale,
      ...("customerId" in context ? context : {}),
    });
    const rows = await this.productOptions(context, undefined, inputs, at);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => {
      const row = byId.get(id);
      if (!row) throw new Error("SQL Server catalog page differs from its pricing projection.");
      return row;
    });
  }
}
