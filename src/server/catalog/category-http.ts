import "server-only";
import type { NextRequest } from "next/server";
import type { ZodType } from "zod";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import type { GuardedSessionBinding } from "@/infrastructure/persistence/guarded-session-repository";
import {
  categoryWriteActions,
  categoryWriteSchemas,
  type CategoryWriteOperation,
} from "@/application/validation/category-management";
import { catalogManagementRouteId } from "@/application/validation/catalog-management";
import { validationFields } from "@/application/validation/errors";
import { requireCatalogManagementRead } from "@/application/services/catalog-management-read";
import {
  AuthorizationError,
  type AuthorizationContext,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { readBoundedJson, validAuthenticationOrigin } from "@/server/authentication/http";
import { authenticationCookies } from "@/server/authentication/cookies";
import { getGuardedAdministration } from "@/server/composition/application-authentication";
import {
  unitWriteActions,
  unitWriteSchemas,
  type UnitWriteOperation,
} from "@/application/validation/unit-management";
import {
  productVariantWriteActions,
  productVariantWriteSchemas,
  productRequestBytes,
  variantRequestBytes,
  isProductLifecycleOperation,
  isVariantLifecycleOperation,
  type ProductVariantWriteOperation,
} from "@/application/validation/product-variant-management";
import {
  productWritesEnabled,
  variantMetadataWritesEnabled,
  variantConversionWritesEnabled,
  priceWritesEnabled,
  productLifecycleWritesEnabled,
  variantLifecycleWritesEnabled,
} from "@/server/config/product-variant-writes";
import { unitWritesEnabled } from "@/server/config/unit-writes";
import { categoryWritesEnabled } from "@/server/config/category-writes";
import { supplierManagementEnabled } from "@/server/config/supplier-writes";
import {
  supplierWriteActions,
  supplierWriteSchemas,
  supplierRequestBytes,
  type SupplierWriteOperation,
} from "@/application/validation/supplier-management";
import {
  priceWriteActions,
  priceWriteSchemas,
  priceRequestBytes,
  type PriceWriteOperation,
  type PriceWriteInput,
} from "@/application/validation/price-management";

const headers = { "Cache-Control": "private, no-store" };

/** Allows only the three approved category mutations under current live write authority. */
export async function categoryManagementWrite(
  request: NextRequest,
  view: string,
  selection: string[],
) {
  return guardedCatalogMutation(
    request,
    selection,
    categoryWritesEnabled() && view === "categories",
    categoryOperation(request, selection),
    categoryWriteSchemas,
    categoryWriteActions,
    (runtime, binding, operation, data) =>
      runtime.guardedAdministration.executeCategory(binding, operation, data),
  );
}

function categoryOperation(
  request: NextRequest,
  selection: string[],
): CategoryWriteOperation | undefined {
  return request.method === "POST" && selection.length === 0
    ? "createCategory"
    : request.method === "PATCH" && selection.length === 1
      ? "editCategory"
      : request.method === "POST" && selection.length === 2 && selection[1] === "move"
        ? "moveCategory"
        : undefined;
}

/** Allows only approved Unit create, metadata update and unreferenced removal. */
export async function unitManagementWrite(request: NextRequest, view: string, selection: string[]) {
  const operation: UnitWriteOperation | undefined =
    request.method === "POST" && selection.length === 0
      ? "createUnit"
      : request.method === "PATCH" && selection.length === 1
        ? "editUnit"
        : request.method === "DELETE" && selection.length === 1
          ? "removeUnit"
          : undefined;
  return guardedCatalogMutation(
    request,
    selection,
    unitWritesEnabled() && view === "units",
    operation,
    unitWriteSchemas,
    unitWriteActions,
    (runtime, binding, operation, data) =>
      runtime.guardedAdministration.executeUnit(binding, operation, data),
  );
}

/** Routes only approved independently enabled Product and Variant commands. */
export async function productVariantManagementWrite(
  request: NextRequest,
  view: string,
  selection: string[],
) {
  const product = view === "products";
  const lifecycleOperation: ProductVariantWriteOperation | undefined =
    request.method === "POST" && selection.length === 2
      ? selection[1] === "archive"
        ? product
          ? "archiveProduct"
          : view === "variants"
            ? "archiveVariant"
            : undefined
        : selection[1] === "restore"
          ? product
            ? "restoreProduct"
            : view === "variants"
              ? "restoreVariant"
              : undefined
          : undefined
      : undefined;
  const operation: ProductVariantWriteOperation | undefined =
    lifecycleOperation ??
    (product
      ? request.method === "POST" && selection.length === 0
        ? "createProduct"
        : request.method === "PATCH" && selection.length === 1
          ? "editProduct"
          : request.method === "POST" && selection.length === 2 && selection[1] === "publication"
            ? "setProductPublished"
            : undefined
      : view === "variants"
        ? request.method === "PATCH" && selection.length === 1
          ? "editVariant"
          : request.method === "POST" && selection.length === 0
            ? "createVariant"
            : request.method === "PATCH" && selection.length === 2 && selection[1] === "units"
              ? "editVariantUnits"
              : undefined
        : undefined);
  return guardedCatalogMutation(
    request,
    selection,
    isProductLifecycleOperation(operation)
      ? productLifecycleWritesEnabled()
      : isVariantLifecycleOperation(operation)
        ? variantLifecycleWritesEnabled()
        : product
          ? productWritesEnabled()
          : view === "variants" &&
            (operation === "editVariant"
              ? variantMetadataWritesEnabled()
              : variantConversionWritesEnabled()),
    operation,
    productVariantWriteSchemas,
    productVariantWriteActions,
    (runtime, binding, op, data) =>
      runtime.guardedAdministration.executeProductVariant(binding, op, data),
    product ? productRequestBytes : variantRequestBytes,
  );
}

/** Applies the approved scoped Price create, amount edit and removal boundary. */
export async function priceManagementWrite(
  request: NextRequest,
  view: string,
  selection: string[],
) {
  const operation: PriceWriteOperation | undefined =
    request.method === "POST" && selection.length === 0
      ? "createPrice"
      : request.method === "PATCH" && selection.length === 1
        ? "editPrice"
        : request.method === "DELETE" && selection.length === 1
          ? "removePrice"
          : undefined;
  return guardedCatalogMutation(
    request,
    selection,
    priceWritesEnabled() && view === "prices",
    operation,
    priceWriteSchemas,
    priceWriteActions,
    (runtime, binding, op, data) => runtime.guardedAdministration.executePrice(binding, op, data),
    priceRequestBytes,
    (actor, op, data) =>
      requireCatalogManagementRead(
        actor,
        "prices",
        op === "createPrice"
          ? (data as PriceWriteInput<"createPrice">).customerId === null
            ? "list"
            : "customer"
          : undefined,
      ),
  );
}

/** Dispatches only the four approved Supplier mutations with independent Supplier read authority. */
export async function supplierManagementWrite(
  request: NextRequest,
  view: string,
  selection: string[],
) {
  const operation: SupplierWriteOperation | undefined =
    request.method === "POST" && selection.length === 0
      ? "createSupplier"
      : request.method === "PATCH" && selection.length === 1
        ? "editSupplier"
        : request.method === "POST" && selection.length === 2 && selection[1] === "archive"
          ? "archiveSupplier"
          : request.method === "POST" && selection.length === 2 && selection[1] === "restore"
            ? "restoreSupplier"
            : undefined;
  return guardedCatalogMutation(
    request,
    selection,
    supplierManagementEnabled() && view === "suppliers",
    operation,
    supplierWriteSchemas,
    supplierWriteActions,
    (runtime, binding, op, data) =>
      runtime.guardedAdministration.executeSupplier(binding, op, data),
    supplierRequestBytes,
    (actor) => requireCatalogManagementRead(actor, "suppliers"),
  );
}

/** Shared HTTP authority, strict input and response boundary for catalog mutations. */
async function guardedCatalogMutation<K extends string>(
  request: NextRequest,
  selection: string[],
  enabled: boolean,
  operation: K | undefined,
  schemas: Record<K, ZodType>,
  actions: Record<K, AuthorizationAction>,
  execute: (
    runtime: NonNullable<Awaited<ReturnType<typeof getGuardedAdministration>>>,
    binding: GuardedSessionBinding | null,
    operation: K,
    data: unknown,
  ) => Promise<{ id: number }>,
  byteLimit?: number,
  authorize?: (actor: AuthorizationContext, operation: K, data: unknown) => void,
) {
  try {
    if (!enabled || !operation || request.nextUrl.searchParams.size)
      throw new AuthorizationError("NOT_FOUND");
    if (!validAuthenticationOrigin(request)) throw new AuthorizationError("FORBIDDEN");
    const actor = await currentAuthorization(await getCurrentIdentity());
    requireCatalogManagementRead(actor);
    if (!actor.actions.has(actions[operation])) throw new AuthorizationError("FORBIDDEN");
    const body = await readBoundedJson(request, byteLimit);
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.hasOwn(body, "id"))
      throw new AuthorizationError("INVALID_INPUT");
    const id =
      selection.length === 0 ? undefined : catalogManagementRouteId.safeParse(selection[0]);
    if (id && !id.success) throw new AuthorizationError("INVALID_INPUT");
    const parsed = schemas[operation].safeParse(id ? { ...body, id: id.data } : body);
    if (!parsed.success)
      return Response.json(
        { ok: false, code: "invalid", fields: validationFields(parsed.error) },
        { headers, status: 400 },
      );
    authorize?.(actor, operation, parsed.data);
    const runtime = await getGuardedAdministration(request.headers.get("host"));
    if (!runtime) throw new AuthorizationError("UNAVAILABLE");
    const binding = await runtime.sessions.administrativeBinding(
      request.cookies.get(authenticationCookies.access)?.value,
    );
    const result = await execute(runtime, binding, operation, parsed.data);
    return Response.json(
      { ok: true, data: result },
      { headers, status: selection.length === 0 ? 201 : 200 },
    );
  } catch (error) {
    const code = isAuthorizationError(error) ? error.code : "UNAVAILABLE";
    const statuses = {
      UNAUTHENTICATED: 401,
      FORBIDDEN: 403,
      UNAVAILABLE: 503,
      INVALID_INPUT: 400,
      NOT_FOUND: 404,
      CONFLICT: 409,
    };
    return Response.json({ ok: false, code }, { headers, status: statuses[code] });
  }
}
