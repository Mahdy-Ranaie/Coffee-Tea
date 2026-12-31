import type {
  CatalogLookup,
  CatalogLookupOption,
  CatalogManagementDetails,
  CatalogManagementQuery,
  CatalogManagementReadRows,
  CatalogManagementView,
} from "@/application/dto/catalog-management";
import type { GridPage } from "@/types/data-grid";
import type {
  UnitCompatibilityQuery,
  UnitCompatibilityRow,
} from "@/application/dto/unit-compatibility";
import type {
  CategoryWriteOperation,
  CategoryWriteInput,
} from "@/application/validation/category-management";
import type { UnitWriteOperation, UnitWriteInput } from "@/application/validation/unit-management";
import type {
  PriceWriteOperation,
  PriceWriteInput,
} from "@/application/validation/price-management";
import type {
  ProductVariantWriteOperation,
  ProductVariantWriteInput,
} from "@/application/validation/product-variant-management";
import type { CatalogManagementResult } from "@/application/dto/catalog-management";
import type {
  SupplierDetail,
  SupplierRow,
  SupplierQuery,
  SupplierLookupOption,
} from "@/application/dto/supplier-management";
import type {
  SupplierWriteInput,
  SupplierWriteOperation,
} from "@/application/validation/supplier-management";

/** Sends the confirmed legacy category command to its specific SQL-backed route. */
export async function writeCategory<K extends CategoryWriteOperation>(
  operation: K,
  input: CategoryWriteInput<K>,
): Promise<CatalogManagementResult<{ id: number }>> {
  const { id, ...body } = input as CategoryWriteInput<CategoryWriteOperation> & { id?: number };
  const path =
    operation === "createCategory"
      ? "categories"
      : operation === "editCategory"
        ? "categories/" + id
        : "categories/" + id + "/move";
  return sendCatalogWrite(path, operation === "editCategory" ? "PATCH" : "POST", body);
}

/** Sends the confirmed Unit mutation over the allowlisted route. */
export async function writeUnit<K extends UnitWriteOperation>(
  operation: K,
  input: UnitWriteInput<K>,
): Promise<CatalogManagementResult<{ id: number }>> {
  const { id, ...body } = input as UnitWriteInput<UnitWriteOperation> & { id?: number };
  return sendCatalogWrite(
    operation === "createUnit" ? "units" : "units/" + id,
    operation === "createUnit" ? "POST" : operation === "editUnit" ? "PATCH" : "DELETE",
    body,
    "unit_write_conflict",
  );
}

/** Sends the confirmed scoped Price command with exact decimal text. */
export async function writePrice<K extends PriceWriteOperation>(
  operation: K,
  input: PriceWriteInput<K>,
): Promise<CatalogManagementResult<{ id: number }>> {
  const { id, ...body } = input as PriceWriteInput<PriceWriteOperation> & { id?: number };
  return sendCatalogWrite(
    operation === "createPrice" ? "prices" : "prices/" + id,
    operation === "createPrice" ? "POST" : operation === "editPrice" ? "PATCH" : "DELETE",
    body,
  );
}

/** Sends the confirmed Supplier command with immutable identity in the route. */
export async function writeSupplier<K extends SupplierWriteOperation>(
  operation: K,
  input: SupplierWriteInput<K>,
): Promise<CatalogManagementResult<{ id: number }>> {
  const { id, ...body } = input as SupplierWriteInput<SupplierWriteOperation> & { id?: number };
  const path =
    operation === "createSupplier"
      ? "suppliers"
      : "suppliers/" +
        id +
        (operation === "archiveSupplier"
          ? "/archive"
          : operation === "restoreSupplier"
            ? "/restore"
            : "");
  return sendCatalogWrite(path, operation === "editSupplier" ? "PATCH" : "POST", body);
}

/** Sends a confirmed Product or Variant command to its specific approved route. */
export async function writeProductVariant<K extends ProductVariantWriteOperation>(
  operation: K,
  input: ProductVariantWriteInput<K>,
): Promise<CatalogManagementResult<{ id: number }>> {
  const { id, ...body } = input as ProductVariantWriteInput<ProductVariantWriteOperation> & {
    id?: number;
  };
  const path =
    operation === "archiveProduct" || operation === "restoreProduct"
      ? "products/" + id + (operation === "archiveProduct" ? "/archive" : "/restore")
      : operation === "archiveVariant" || operation === "restoreVariant"
        ? "variants/" + id + (operation === "archiveVariant" ? "/archive" : "/restore")
        : operation === "createProduct"
          ? "products"
          : operation === "createVariant"
            ? "variants"
            : operation === "editVariantUnits"
              ? "variants/" + id + "/units"
              : operation === "editVariant"
                ? "variants/" + id
                : "products/" + id + (operation === "setProductPublished" ? "/publication" : "");
  const lifecycle =
    operation === "archiveProduct" ||
    operation === "restoreProduct" ||
    operation === "archiveVariant" ||
    operation === "restoreVariant";
  return sendCatalogWrite(
    path,
    operation === "createProduct" ||
      operation === "createVariant" ||
      operation === "setProductPublished" ||
      lifecycle
      ? "POST"
      : "PATCH",
    body,
    lifecycle
      ? operation.startsWith("archive")
        ? "lifecycle_archive_conflict"
        : "lifecycle_restore_conflict"
      : undefined,
  );
}

/** Shared response classification and no-store transport for guarded catalog writes. */
async function sendCatalogWrite(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body: object,
  conflictFeedback = "conflict",
): Promise<CatalogManagementResult<{ id: number }>> {
  try {
    const response = await fetch("/api/v1/staff/catalog/management/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const result = await response.json();
    if (response.ok && result.ok === true && Number.isSafeInteger(result.data?.id))
      return { ok: true, data: { id: result.data.id } };
    if (response.status === 400)
      return {
        ok: false,
        code: "invalid",
        fields:
          result.code === "invalid" && result.fields ? result.fields : { request: ["invalid"] },
      };
    const code =
      response.status === 409 ? "conflict" : response.status === 404 ? "missing" : "blocked";
    return {
      ok: false,
      code,
      fields: {
        request: [
          code !== "blocked"
            ? code === "conflict"
              ? conflictFeedback
              : code
            : response.status === 401 || response.status === 403
              ? "category_write_forbidden"
              : "category_write_unavailable",
        ],
      },
    };
  } catch {
    return { ok: false, code: "blocked", fields: { request: ["category_write_unavailable"] } };
  }
}

type ReadFailure = { ok: false; code: string };
type ReadResponse<T> = { ok: true; data: T } | ReadFailure;

async function readManagement<T>(
  path: string,
  query: Record<string, string | undefined>,
  signal?: AbortSignal,
): Promise<ReadResponse<T>> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) params.set(name, value);
  }
  const response = await fetch("/api/v1/staff/catalog/management/" + path + "?" + params, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) return { ok: false, code: response.status === 404 ? "missing" : "unavailable" };
  return response.json() as Promise<ReadResponse<T>>;
}

/** Bounded read-only transport for authorized management screens. */
export const catalogManagementApi = {
  /** Loads authorized Supplier management rows. */
  suppliers(input: SupplierQuery, signal?: AbortSignal) {
    return readManagement<GridPage<SupplierRow>>("suppliers", input, signal);
  },
  /** Loads the exact current Supplier state for a confirmed operation. */
  supplierDetail(id: number, signal?: AbortSignal) {
    return readManagement<SupplierDetail>("suppliers/" + id, {}, signal);
  },
  /** Retrieves only the bounded active reference projection. */
  supplierLookup(search: string, page = 1, signal?: AbortSignal) {
    return readManagement<GridPage<SupplierLookupOption>>(
      "lookups",
      { kind: "suppliers", search, page: String(page), pageSize: "25" },
      signal,
    );
  },
  /** Retrieves only stored owner-approved directed compatibility pairs. */
  unitCompatibilities(input: UnitCompatibilityQuery, signal?: AbortSignal) {
    return readManagement<GridPage<UnitCompatibilityRow>>("unit-compatibilities", input, signal);
  },
  /** Loads a server-composed page and filtered total. */
  list<K extends CatalogManagementView>(
    view: K,
    input: CatalogManagementQuery<K>,
    signal?: AbortSignal,
  ) {
    return readManagement<GridPage<CatalogManagementReadRows[K]>>(view, input, signal);
  },
  /** Loads reference values for an existing grid filter. */
  lookup(kind: CatalogLookup, search: string, page = 1, signal?: AbortSignal) {
    return readManagement<GridPage<CatalogLookupOption>>(
      "lookups",
      { kind, search, page: String(page), pageSize: "25" },
      signal,
    );
  },
  /** Loads one current read-only record from the management route. */
  detail<K extends CatalogManagementView>(view: K, id: number, signal?: AbortSignal) {
    return readManagement<CatalogManagementDetails[K]>(view + "/" + id, {}, signal);
  },
};
