import "server-only";

import type {
  CatalogCategory,
  CatalogContext,
  CatalogQuery,
  SellerCatalogItem,
} from "@/application/dto/catalog";
import type {
  CustomerOption,
  CustomerQuery,
  ProductOption,
  ProductQuery,
} from "@/application/dto/orders";
import type {
  CatalogCustomer,
  IOrderCatalogRepository,
} from "@/application/interfaces/order-repository";
import type { IProductCatalogRepository } from "@/application/interfaces/product-catalog-repository";
import { priceUnit, requireOrderCustomer } from "@/application/services/order-pricing-service";
import { availableStock } from "@/application/services/order-stock";
import { normalizeBusinessText } from "@/lib/business-text.mjs";
import { pageProjectedRows } from "./in-memory-read-repository";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const compare = (a: string | number, b: string | number) => collator.compare(String(a), String(b));
const categoryChoices = (values: string[]) =>
  [...new Set(values)].sort(collator.compare).map((value) => ({ value, label: value }));
const productColumns = {
  name: (row: ProductOption) => row.name,
  sku: (row: ProductOption) => row.sku,
  category: (row: ProductOption) => row.category,
  price: (row: ProductOption) => row.units[0].price,
  stock: (row: ProductOption) => row.allocatedMilli,
};

/** Resolves direct or descendant category codes with cycle-safe traversal. */
function categoryScope(categories: readonly CatalogCategory[], code: string, descendants: boolean) {
  const included = new Set([code]);
  if (!descendants) return included;
  const children = new Map<string, string[]>();
  for (const row of categories) {
    if (row.parent) children.set(row.parent, [...(children.get(row.parent) ?? []), row.code]);
  }
  for (const parent of included) {
    for (const child of children.get(parent) ?? []) included.add(child);
  }
  return included;
}

/** Compares optional price limits against exact integer rial in the variant's first selling unit. */
function withinPrice(price: string, min?: string, max?: string) {
  const value = BigInt(price);
  return (min === undefined || value >= BigInt(min)) && (max === undefined || value <= BigInt(max));
}

/** Projects customer details and compares current debt with the saved credit limit. */
export function customerOption(
  customer: Pick<
    CatalogCustomer,
    "id" | "code" | "name" | "type" | "group" | "businessName" | "debt" | "offerBps" | "creditLimit"
  >,
): CustomerOption {
  const { id, code, name, type, group, businessName, debt, offerBps } = customer;
  return {
    id,
    code,
    name,
    type,
    group,
    businessName,
    debt,
    offerBps,
    creditWarning: BigInt(debt) > BigInt(customer.creditLimit),
  };
}

/** Computes the existing catalog reads from the supplied authoritative data source. */
export class OrderCatalogReader implements IOrderCatalogRepository, IProductCatalogRepository {
  /** Supplies the transaction-consistent catalog, category hierarchy and shop clock. */
  constructor(
    private readonly loadPricingContext: IOrderCatalogRepository["readPricingContext"],
    private readonly readCategories: IProductCatalogRepository["catalogCategories"],
    private readonly now: () => string,
  ) {}

  /** @inheritDoc */
  readPricingContext() {
    return this.loadPricingContext();
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#findCustomers} */
  async findCustomers(query: CustomerQuery) {
    const { customers } = (await this.readPricingContext()).catalog;
    const page = pageProjectedRows<CatalogCustomer, CustomerQuery>(
      customers.filter((row) => row.active),
      query,
      {
        searchValues: (row) => [row.code, row.name, row.mobile, row.businessName ?? ""],
        matchesFilters: (row, filters) =>
          (!filters.type || filters.type === row.type) &&
          (!filters.group ||
            normalizeBusinessText(filters.group) === normalizeBusinessText(row.group)),
        compare: (a, b, key) => compare(a[key], b[key]),
        compareTies: (a, b) => a.id - b.id,
      },
    );
    return { ...page, items: page.items.map(customerOption) };
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#getCustomer} */
  async getCustomer(id: number) {
    const { customers } = (await this.readPricingContext()).catalog;
    const customer = customers.find((item) => item.id === id && item.active);
    return customer ? customerOption(customer) : null;
  }

  /** Builds active variants with priced units and stock for the whole shop or the current seller. */
  protected async productOptions(
    context: CatalogContext,
    ids?: ReadonlySet<number>,
    inputs?: Awaited<ReturnType<IOrderCatalogRepository["readPricingContext"]>>,
    at = this.now(),
  ) {
    const { catalog, allocations } = inputs ?? (await this.readPricingContext());
    const customer =
      "customerId" in context ? requireOrderCustomer(catalog, context.customerId) : context;
    const sellers =
      "sellerId" in context
        ? [context.sellerId]
        : [...new Set(allocations.map(({ sellerId }) => sellerId))];
    const products = new Map(
      catalog.products
        .filter(
          (product) => product.active && ("sellerId" in context || product.published === true),
        )
        .map((product) => [product.id, product]),
    );
    const units = new Map(catalog.units.map((unit) => [unit.id, unit]));
    return catalog.variants.flatMap((variant): SellerCatalogItem[] => {
      const product = products.get(variant.productId);
      if (!variant.active || !product || (ids && !ids.has(variant.id))) return [];
      const options = variant.units.flatMap(({ unitId, baseFactor }) => {
        const unit = units.get(unitId);
        const price = priceUnit(catalog, customer, variant.id, unitId);
        return unit && price ? [{ ...unit, ...price, baseFactor }] : [];
      });
      if (!options.length) return [];
      const stock = sellers.reduce(
        (sum, sellerId) => sum + availableStock(catalog, allocations, sellerId, variant.id, at),
        0n,
      );
      return [
        {
          id: variant.id,
          productId: product.id,
          name: product.name,
          variantName: variant.name,
          sku: variant.sku,
          barcode: variant.barcode,
          category: product.category,
          categoryCode: product.categoryCode ?? product.category.toLowerCase(),
          description: product.description ?? "",
          thumbnail: product.thumbnail,
          baseUnit: variant.baseUnit,
          allocatedMilli: String(stock),
          available: stock > 0n,
          units: options,
        },
      ];
    });
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#getProducts} */
  getProducts(customerId: number, sellerId: number, variantIds: number[]) {
    return this.productOptions({ customerId, sellerId }, new Set(variantIds));
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#findProducts} */
  async findProducts(customerId: number, sellerId: number, query: ProductQuery) {
    return this.pageProducts(await this.productOptions({ customerId, sellerId }), query, true);
  }

  /** {@inheritDoc application/interfaces/product-catalog-repository!IProductCatalogRepository#findCatalog} */
  async findCatalog(context: CatalogContext, query: CatalogQuery) {
    return this.pageProducts(await this.productOptions(context), query, false);
  }

  /** Reuses bounded grid queries for both the legacy selector request and hierarchy-aware requests. */
  private async pageProducts(
    rows: SellerCatalogItem[],
    query: CatalogQuery,
    legacyCategory: boolean,
  ) {
    const { category, categoryScope: scope } = query.filters;
    const codes =
      category && !legacyCategory
        ? categoryScope(
            scope === "descendants" ? await this.catalogCategories() : [],
            category,
            scope === "descendants",
          )
        : null;
    return pageProjectedRows<SellerCatalogItem, CatalogQuery>(rows, query, {
      searchValues: (row) => [row.name, row.variantName, row.sku, row.barcode ?? ""],
      matchesFilters: (row, filters) =>
        (query.productId === undefined || row.productId === query.productId) &&
        (!category ||
          (codes
            ? codes.has(row.categoryCode)
            : normalizeBusinessText(category) === normalizeBusinessText(row.category))) &&
        (!filters.variant ||
          normalizeBusinessText(row.variantName.normalize("NFC")).includes(
            normalizeBusinessText(filters.variant.normalize("NFC")),
          )) &&
        (!filters.availability || row.available === (filters.availability === "available")) &&
        withinPrice(row.units[0].price, filters.minPrice, filters.maxPrice),
      compare: (a, b, key) => compare(productColumns[key](a), productColumns[key](b)),
      compareTies: (a, b) => a.id - b.id,
    });
  }

  /** {@inheritDoc application/interfaces/product-catalog-repository!IProductCatalogRepository#catalogCategories} */
  catalogCategories() {
    return this.readCategories();
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#categories} */
  async categories() {
    const { products } = (await this.readPricingContext()).catalog;
    return categoryChoices(products.filter((row) => row.active).map((row) => row.category));
  }

  /** {@inheritDoc application/interfaces/order-repository!IOrderCatalogRepository#customerGroups} */
  async customerGroups() {
    const { customers } = (await this.readPricingContext()).catalog;
    return categoryChoices(customers.filter((row) => row.active).map((row) => row.group));
  }
}
