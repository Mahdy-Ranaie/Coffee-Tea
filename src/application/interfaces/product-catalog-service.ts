import type {
  CatalogCategory,
  CatalogQuery,
  CustomerCatalogItem,
  PublicCatalogItem,
  SellerCatalogItem,
} from "@/application/dto/catalog";
import type { OrderActor } from "@/application/dto/orders";
import type { GridPage } from "@/types/data-grid";

/** Catalog reads shared by public browsing, order entry and seller presentation. */
export interface IProductCatalogService {
  /** Lists category navigation metadata without loading the product collection. */
  categories(): Promise<readonly CatalogCategory[]>;
  /** Reads one bounded page of published, publicly priced Variants, optionally scoped to a Product. */
  browse(query: CatalogQuery): Promise<GridPage<PublicCatalogItem>>;
  /** Reads one customer-priced page with exact allocations for an authorized seller. */
  select(
    actor: OrderActor,
    customerId: number,
    query: CatalogQuery,
  ): Promise<GridPage<SellerCatalogItem>>;
  /** Reads one customer-safe page with selling prices for the seller's chosen customer. */
  present(
    actor: OrderActor,
    customerId: number,
    query: CatalogQuery,
  ): Promise<GridPage<CustomerCatalogItem>>;
}
