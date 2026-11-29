import type {
  CatalogCategory,
  CatalogQuery,
  CustomerCatalogItem,
  SellerCatalogItem,
} from "@/application/dto/catalog";
import type { OrderActor } from "@/application/dto/orders";
import type { GridPage } from "@/types/data-grid";

/** Catalog reads shared by public browsing, order entry and seller presentation. */
export interface IProductCatalogService {
  /** Lists category navigation metadata without loading the product collection. */
  categories(): Promise<readonly CatalogCategory[]>;
  /** Reads one public page with public selling prices and coarse availability. */
  browse(query: CatalogQuery): Promise<GridPage<CustomerCatalogItem>>;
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
