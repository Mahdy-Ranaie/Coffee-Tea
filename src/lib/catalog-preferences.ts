import { z } from "zod";
import { productSorts, type ProductSort } from "@/application/dto/orders";
import { sortOrders, type SortOrder } from "@/types/data-grid";

/** Presentation layouts for the same server-paged catalog. */
export enum CatalogViewType {
  Gallery = "gallery",
  Grid = "grid",
  List = "list",
  DataGrid = "data-grid",
  QuickSell = "quick-sell",
  Showcase = "showcase",
}

/** Display sizes decoupled from layout, with an option that renders no images. */
export enum CatalogImageSize {
  Hidden = "hidden",
  Small = "small",
  Medium = "medium",
  Large = "large",
  ExtraLarge = "extra-large",
}

/** Spacing and information density for product rows and cards. */
export enum CatalogDensity {
  Compact = "compact",
  Comfortable = "comfortable",
  Spacious = "spacious",
}

export const catalogRatios = ["square", "landscape", "portrait"] as const;
export const catalogFits = ["cover", "contain"] as const;
export const catalogFields = ["description", "sku", "category", "price", "availability"] as const;
export const catalogColumns = [1, 2, 3, 4] as const;

/** Independently saved layout, media, information and sort preferences for one catalog audience. */
export interface CatalogPreferences {
  layout: CatalogViewType;
  imageSize: CatalogImageSize;
  imageRatio: (typeof catalogRatios)[number];
  imageFit: (typeof catalogFits)[number];
  density: CatalogDensity;
  columns: (typeof catalogColumns)[number];
  fields: (typeof catalogFields)[number][];
  sortBy: ProductSort;
  sortOrder: SortOrder;
}

/** Browser preference scope, separate from theme and other catalog audiences. */
export type CatalogAudience = "public" | "selection" | "presentation";

const schema = z.strictObject({
  layout: z.enum(CatalogViewType),
  imageSize: z.enum(CatalogImageSize),
  imageRatio: z.enum(catalogRatios),
  imageFit: z.enum(catalogFits),
  density: z.enum(CatalogDensity),
  columns: z.literal(catalogColumns),
  fields: z.array(z.enum(catalogFields)).max(catalogFields.length),
  sortBy: z.enum(productSorts),
  sortOrder: z.enum(sortOrders),
});

/** Returns the host cookie name for one catalog audience. */
export function catalogPreferenceCookie(audience: CatalogAudience) {
  return "pf-catalog-" + audience;
}

/** Reads a saved preference object and falls back to defaults when missing or malformed. */
export function resolveCatalogPreferences(
  audience: CatalogAudience,
  cookie?: string,
): CatalogPreferences {
  try {
    if (cookie) {
      const result = schema.safeParse(JSON.parse(decodeURIComponent(cookie)));
      if (result.success)
        return {
          ...result.data,
          sortBy:
            audience !== "selection" && result.data.sortBy === "stock"
              ? "name"
              : result.data.sortBy,
        };
    }
  } catch {
    // A malformed client preference is ignored.
  }
  return {
    layout: audience === "presentation" ? CatalogViewType.Showcase : CatalogViewType.DataGrid,
    imageSize: audience === "presentation" ? CatalogImageSize.ExtraLarge : CatalogImageSize.Small,
    imageRatio: "square",
    imageFit: "cover",
    density: CatalogDensity.Comfortable,
    columns: 3,
    fields: [...catalogFields],
    sortBy: "name",
    sortOrder: "asc",
  };
}
