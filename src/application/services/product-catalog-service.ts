/**
 * Provides audience-specific product catalog delivery.
 * @module catalog
 */

import type {
  CatalogQuery,
  CustomerCatalogItem,
  SellerCatalogItem,
} from "@/application/dto/catalog";
import type { OrderActor } from "@/application/dto/orders";
import type { IProductCatalogRepository } from "@/application/interfaces/product-catalog-repository";
import type { IProductCatalogService } from "@/application/interfaces/product-catalog-service";
import { canUseOrderAction } from "@/application/services/order-service";
import { OrderError } from "@/domain/errors/order-error";

/** Rejects exact-stock sorting before an audience-safe catalog query runs. */
function requireCustomerSafeSort(query: CatalogQuery) {
  if (query.sortBy === "stock") throw new OrderError("FORBIDDEN");
}

/** Allows only display data and selling prices through either customer-facing projection. */
function customerItem(item: SellerCatalogItem): CustomerCatalogItem {
  const { id, name, variantName, sku, category, description, thumbnail, available, units } = item;
  return {
    id,
    name,
    variantName,
    sku,
    category,
    description,
    thumbnail,
    available,
    units: units.map(({ id, label, price }) => ({ id, label, price })),
  };
}

/**
 * Applies audience authorization before querying and projects customer-visible fields on the server.
 * @serviceId uc-004-product-catalog
 * @see {@link IProductCatalogService}
 */
export class ProductCatalogService implements IProductCatalogService {
  constructor(
    private readonly repository: IProductCatalogRepository,
    private readonly publicPriceList: string,
  ) {}

  /** {@inheritDoc application/interfaces/product-catalog-service!IProductCatalogService#categories} */
  categories() {
    return this.repository.catalogCategories();
  }

  /** {@inheritDoc application/interfaces/product-catalog-service!IProductCatalogService#browse} */
  async browse(query: CatalogQuery) {
    requireCustomerSafeSort(query);
    const page = await this.repository.findCatalog({ priceList: this.publicPriceList }, query);
    return {
      ...page,
      items: page.items.map((row) => ({ ...customerItem(row), productId: row.productId })),
    };
  }

  /** {@inheritDoc application/interfaces/product-catalog-service!IProductCatalogService#select} */
  select(actor: OrderActor, customerId: number, query: CatalogQuery) {
    if (!canUseOrderAction(actor, "catalog.select")) throw new OrderError("FORBIDDEN");
    return this.repository.findCatalog({ customerId, sellerId: actor.id }, query);
  }

  /** {@inheritDoc application/interfaces/product-catalog-service!IProductCatalogService#present} */
  async present(actor: OrderActor, customerId: number, query: CatalogQuery) {
    if (!canUseOrderAction(actor, "catalog.present")) throw new OrderError("FORBIDDEN");
    requireCustomerSafeSort(query);
    const page = await this.repository.findCatalog({ customerId, sellerId: actor.id }, query);
    return { ...page, items: page.items.map(customerItem) };
  }
}
