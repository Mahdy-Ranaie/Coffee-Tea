import type { z } from "zod";
import type {
  supplierManagementQuery,
  supplierLookupQuery,
} from "@/application/validation/supplier-management";
import type { StoredLocalizedTitles } from "@/lib/localized-title";

/** Authorized Supplier management projection. Contact fields remain within this protected contract. */
export type SupplierRow = StoredLocalizedTitles & {
  id: number;
  code: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
};

/** Exact stored metadata with the opaque server-issued optimistic state token. */
export type SupplierDetail = SupplierRow & { expectedState: string };
/** Minimal active reference projection, without personal contact metadata. */
export type SupplierLookupOption = { id: number; code: string; label: string };
/** Validated bounded Supplier grid query. */
export type SupplierReadQuery = z.output<typeof supplierManagementQuery>;
/** Wire query for the Supplier grid. */
export type SupplierQuery = z.input<typeof supplierManagementQuery>;
/** Validated active Supplier selector query. */
export type SupplierLookupQuery = z.output<typeof supplierLookupQuery>;
