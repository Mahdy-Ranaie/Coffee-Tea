import type { z } from "zod";
import type {
  catalogManagementCommands,
  catalogManagementLookupQuery,
  catalogManagementQueries,
} from "@/application/validation/catalog-management";
import type { StoredLocalizedTitles } from "@/lib/localized-title";
import type { GridPage } from "@/types/data-grid";
import type { FieldErrors } from "@/types/api";

/** Stable preview identity and optimistic revision for editable entities. */
export type CatalogEditableSnapshot = StoredLocalizedTitles & { id: number; revision: number };
/** Category grid projection with its resolved parent breadcrumb. */
export type CategoryRow = CatalogEditableSnapshot & {
  code: string;
  label: string;
  parentId: number | null;
  breadcrumb: string;
};
/** Product grid projection with independent activity and publication flags. */
export type ProductRow = CatalogEditableSnapshot & {
  categoryId: number;
  categoryLabel: string;
  name: string;
  active: boolean;
  published: boolean;
  /** Present only after Product lifecycle provenance is available. */
  lifecycleArchived?: boolean;
  thumbnail?: string;
};
/** Product editor projection including the stored description. */
export type ProductDetail = ProductRow & { description: string };
/** Existing unit reference and its integer conversion to the base unit. */
export type SellingUnit = { unitId: number; baseFactor: number };
/** Variant grid projection with exact SKU, barcode and unit identifiers. */
export type VariantRow = CatalogEditableSnapshot & {
  productId: number;
  productLabel: string;
  sku: string;
  barcode: string | null;
  name: string;
  active: boolean;
  baseUnitId: number;
  baseUnitLabel: string;
};
/** Variant editor projection including compatible selling units. */
export type VariantDetail = VariantRow & { sellingUnits: SellingUnit[] };
/** Existing unit reference available for the conversion editor. */
export type UnitOption = StoredLocalizedTitles & {
  id: number;
  code: string;
  label: string;
  maxDecimals: number;
};
/** Unit metadata with a tab-local revision for confirmed edits. */
export type UnitRow = UnitOption & { revision: number };
/** Exact IRR amount and exclusive pricing scope in the browser-safe write contract. */
export type ProductPriceValue = {
  variantId: number;
  unitId: number;
  amount: string;
} & ({ priceListId: number; customerId: null } | { priceListId: null; customerId: number });
/** Price snapshot with resolved display references and a tab-local revision. */
export type ProductPriceRow = ProductPriceValue & {
  id: number;
  revision: number;
  sku: string;
  variantLabel: string;
  unitLabel: string;
  scopeLabel: string;
};
/** Allowlisted catalog mutation operation. */
export type CatalogManagementCommand = keyof typeof catalogManagementCommands;
/** Wire input for the selected catalog mutation. */
export type CatalogManagementInput<K extends CatalogManagementCommand> = z.input<
  (typeof catalogManagementCommands)[K]
>;
/** Allowlisted catalog grid. */
export type CatalogManagementView = keyof typeof catalogManagementQueries;
/** Wire query for the selected catalog grid. */
export type CatalogManagementQuery<K extends CatalogManagementView> = z.input<
  (typeof catalogManagementQueries)[K]
>;
/** Row projections associated with each supported management grid. */
export type CatalogManagementRows = {
  categories: CategoryRow;
  products: ProductRow;
  variants: VariantRow;
  units: UnitRow;
  prices: ProductPriceRow;
};

/** Live grid rows omit the fixture revision. Parent labels are projected with the page. */
export type CatalogManagementReadRows = {
  [K in CatalogManagementView]: Omit<CatalogManagementRows[K], "revision">;
} & { categories: { parentLabel: string | null } };

/** Screen rows can carry either live fields or a fixture-only optimistic revision. */
export type CatalogManagementDisplayRows = {
  [K in CatalogManagementView]: CatalogManagementRows[K] | CatalogManagementReadRows[K];
};

/** Authorized detail projections without editable preview state. */
export type CatalogManagementDetails = Omit<
  CatalogManagementReadRows,
  "categories" | "products" | "variants" | "units" | "prices"
> & {
  prices: CatalogManagementReadRows["prices"] & { expectedState: string };
  units: CatalogManagementReadRows["units"] & { expectedState: string };
  categories: CatalogManagementReadRows["categories"] & { expectedState: string };
  products: Omit<ProductDetail, "revision"> & {
    expectedState: string;
    /** Separately binds the archive provenance for lifecycle operations. */
    lifecycleExpectedState?: string;
  };
  variants: Omit<VariantDetail, "revision" | "sellingUnits"> & {
    expectedState: string;
    sellingUnits: (SellingUnit & { label: string })[];
  };
};

/** Validated query for a management collection. */
export type CatalogManagementReadQuery<K extends CatalogManagementView> = z.output<
  (typeof catalogManagementQueries)[K]
>;
/** Validated parameters for a bounded management selector. */
export type CatalogManagementLookupQuery = z.output<typeof catalogManagementLookupQuery>;
/** Operation result with field-specific feedback on rejection. */
export type CatalogManagementResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: "invalid" | "missing" | "conflict" | "blocked"; fields: FieldErrors };
/** Bounded options for selectors, with the numeric ID kept independent of display text. */
export type CatalogLookupOption = StoredLocalizedTitles & {
  id: number;
  label: string;
  code?: string;
  breadcrumb?: string;
  maxDecimals?: number;
};
/** Supported catalog selector sources. */
export type CatalogLookup =
  "categories" | "products" | "units" | "variants" | "priceLists" | "customers";

/** Preview service boundary for server-paged reads, lookups and confirmed edits. */
export interface CatalogManagementAdapter {
  /** Returns the requested page after validation, filtering and stable sorting. */
  list<K extends CatalogManagementView>(
    view: K,
    input: CatalogManagementQuery<K>,
    signal?: AbortSignal,
  ): Promise<CatalogManagementResult<GridPage<CatalogManagementRows[K]>>>;
  /** Returns a bounded page of matching references. Unit lookups can restrict results to a base unit and its compatible selling units. */
  lookup(
    kind: CatalogLookup,
    search: string,
    page?: number,
    signal?: AbortSignal,
    compatibleWith?: number,
  ): Promise<CatalogManagementResult<GridPage<CatalogLookupOption>>>;
  /** Reads a category by its stable preview ID. */
  category(id: number): CatalogManagementResult<CategoryRow>;
  /** Reads a product editor snapshot or returns a missing result. */
  product(id: number): CatalogManagementResult<ProductDetail>;
  /** Reads an editor snapshot with its selling units. */
  variant(id: number): CatalogManagementResult<VariantDetail>;
  /** Reads a unit reference, including its current preview-localized label. */
  unit(id: number): CatalogManagementResult<UnitOption>;
  /** Validates one confirmed command and applies the fixture change atomically. */
  execute<K extends CatalogManagementCommand>(
    operation: K,
    input: CatalogManagementInput<K>,
  ): CatalogManagementResult<{ id: number }>;
}
