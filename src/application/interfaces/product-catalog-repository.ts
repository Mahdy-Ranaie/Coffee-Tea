import type {
  CatalogCategory,
  CatalogContext,
  CatalogQuery,
  SellerCatalogItem,
} from "@/application/dto/catalog";
import type { GridPage } from "@/types/data-grid";

/** Specialized query port implemented by the same adapter that hydrates saved order selections. */
export interface IProductCatalogRepository {
  /** Returns the category hierarchy required by catalog filters. */
  catalogCategories(): Promise<readonly CatalogCategory[]>;
  /** Returns a filtered page of priced variants using the supplied stock and pricing context. */
  findCatalog(context: CatalogContext, query: CatalogQuery): Promise<GridPage<SellerCatalogItem>>;
}
