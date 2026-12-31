import type { ProductOption, ProductSort } from "./orders";
import type { GridRequest } from "@/types/data-grid";

/** Filters applied before catalog rows are counted, sorted and paged. */
export type CatalogFilters = {
  category: string;
  categoryScope: "direct" | "descendants";
  variant: string;
  availability: "available" | "unavailable";
  minPrice: string;
  maxPrice: string;
};

/** Shared bounded request for public browsing, seller selection and customer presentation. */
export type CatalogQuery = GridRequest<ProductSort, CatalogFilters> & {
  /** Validated Product ID for the server-rendered detail page, independent of the Variant ID. */
  productId?: number;
  /** Original text for bilingual title matching, before legacy SKU digit conversion. */
  titleSearch?: string;
};

/** A category reference with a stable code and an optional parent code. */
export type CatalogCategory = { code: string; label: string; parent?: string };

/** Product metadata shared by editor and display projections. */
export type CatalogMetadata = {
  description: string;
  categoryCode: string;
  available: boolean;
};

/** Internal selection row with exact seller allocation and units required by the order editor. */
export type SellerCatalogItem = ProductOption & CatalogMetadata;

/** Allowlisted customer-visible fields. Each unit exposes only its display label and selling price. */
export type CustomerCatalogItem = {
  id: number;
  name: string;
  variantName: string;
  sku: string;
  category: string;
  description: string;
  thumbnail?: string;
  available: boolean;
  units: { id: string; label: string; price: string }[];
};

/** Public navigation retains the Variant row key and links all sibling Variants to one Product. */
export type PublicCatalogItem = CustomerCatalogItem & { productId: number };

/** Specifies how the same repository resolves stock and selling prices. */
export type CatalogContext = { customerId: number; sellerId: number } | { priceList: string };
