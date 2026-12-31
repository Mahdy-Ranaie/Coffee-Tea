import type {
  CatalogLookupOption,
  CatalogManagementDetails,
  CatalogManagementLookupQuery,
  CatalogManagementReadQuery,
  CatalogManagementReadRows,
  CatalogManagementView,
} from "@/application/dto/catalog-management";
import type { GridPage } from "@/types/data-grid";
import type {
  SupplierDetail,
  SupplierRow,
  SupplierReadQuery,
  SupplierLookupQuery,
  SupplierLookupOption,
} from "@/application/dto/supplier-management";
import type {
  UnitCompatibilityReadQuery,
  UnitCompatibilityRow,
} from "@/application/dto/unit-compatibility";

/** Price families independently allowed by the current staff authorization. */
export type ManagementPriceScope = "list" | "customer" | "both";

/** Read-only catalog management access, independent of order and public catalog projections. */
export interface CatalogManagementReader {
  /** Pages authorized Supplier management fields, applying the same search and active-state filter to count and rows. */
  listSuppliers(input: SupplierReadQuery): Promise<GridPage<SupplierRow>>;
  /** Returns a single authorized Supplier and its canonical state, including inactive records. */
  supplierDetail(id: number): Promise<SupplierDetail | null>;
  /** Returns only active Supplier reference IDs, codes and localized labels. */
  lookupSuppliers(input: SupplierLookupQuery): Promise<GridPage<SupplierLookupOption>>;
  /** Indicates whether the existing database and runtime read permissions support the deployed compatibility collection. */
  unitCompatibilityAvailable(): Promise<boolean>;
  /** Pages explicit owner-approved directed pairs under the current catalog read authorization. No reverse/self/transitive pairs are inferred. */
  listUnitCompatibilities(
    input: UnitCompatibilityReadQuery,
  ): Promise<GridPage<UnitCompatibilityRow>>;
  /** Pages projected, filtered rows and counts within the authorized price scope. */
  list: {
    [K in CatalogManagementView]: (
      input: CatalogManagementReadQuery<K>,
      priceScope: ManagementPriceScope,
    ) => Promise<GridPage<CatalogManagementReadRows[K]>>;
  };
  /** Returns a single accessible snapshot or null, with server-issued expected-state tokens for guarded Category, Unit, Product and Variant mutations. */
  detail: {
    [K in CatalogManagementView]: (
      id: number,
      priceScope: ManagementPriceScope,
    ) => Promise<CatalogManagementDetails[K] | null>;
  };
  /** Returns a bounded selector page using stable database IDs. */
  lookup(input: CatalogManagementLookupQuery): Promise<GridPage<CatalogLookupOption>>;
}
