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
import type { GridPage } from "@/types/data-grid";

/** Rejects exact-stock sorting before an audience-safe catalog query runs. */
function requireCustomerSafeSort(query: CatalogQuery) {
  if (query.sortBy === "stock") throw new OrderError("FORBIDDEN");
}

/** Projects a public or presentation page without internal allocation, pricing source or unit conversion fields. */
function customerPage(page: GridPage<SellerCatalogItem>): GridPage<CustomerCatalogItem> {
  return {
    ...page,
    items: page.items.map(
      ({ id, name, variantName, sku, category, description, thumbnail, available, units }) => ({
        id,
        name,
        variantName,
        sku,
        category,
        description,
        thumbnail,
        available,
        units: units.map(({ id, label, price }) => ({ id, label, price })),
      }),
    ),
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
    return customerPage(
      await this.repository.findCatalog({ priceList: this.publicPriceList }, query),
    );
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
    return customerPage(
      await this.repository.findCatalog({ customerId, sellerId: actor.id }, query),
    );
  }
}
