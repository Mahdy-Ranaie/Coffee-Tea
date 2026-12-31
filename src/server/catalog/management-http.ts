import "server-only";

import type { NextRequest } from "next/server";
import type { CatalogManagementView } from "@/application/dto/catalog-management";
import { requireCatalogManagementRead } from "@/application/services/catalog-management-read";
import {
  AuthorizationError,
  isAuthorizationError,
  type AuthorizationFailure,
} from "@/application/services/authorization-service";
import {
  catalogManagementLookupQuery,
  catalogManagementQueries,
  catalogManagementRouteId,
} from "@/application/validation/catalog-management";
import { parseGridQuery } from "@/application/validation/grid-query";
import { currentAuthorization } from "@/server/authorization/current";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { createCatalogManagementReader } from "@/server/composition/catalog-management";
import { primaryDevelopmentSqlSelected } from "@/server/config/isolated-sql-server";
import { unitCompatibilityQuery } from "@/application/validation/unit-compatibility";
import {
  supplierManagementQuery,
  supplierLookupQuery,
} from "@/application/validation/supplier-management";
import { supplierManagementEnabled } from "@/server/config/supplier-writes";

const headers = { "Cache-Control": "private, no-store" };
const status: Record<AuthorizationFailure, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  UNAVAILABLE: 503,
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
};

function parsedList<Query>(
  query: { ok: true; data: Query } | { ok: false; fields: Record<string, string[]> },
  read: (query: Query) => Promise<unknown>,
) {
  if (!query.ok) return invalid(query.fields);
  return success(read(query.data));
}

function invalid(fields: Record<string, string[]>) {
  return Response.json({ ok: false, code: "invalid", fields }, { headers, status: 400 });
}

async function success(operation: Promise<unknown>) {
  const data = await operation;
  if (data === null) throw new AuthorizationError("NOT_FOUND");
  return Response.json({ ok: true, data }, { headers });
}

/** GET-only management surface. Authorizes every list, lookup and detail before SQL access. */
export async function catalogManagementGet(
  request: NextRequest,
  view: string,
  selection: string[],
) {
  try {
    if (!primaryDevelopmentSqlSelected()) throw new AuthorizationError("NOT_FOUND");
    if (view === "unit-compatibilities" && selection.length !== 0)
      throw new AuthorizationError("NOT_FOUND");
    const actor = await currentAuthorization(await getCurrentIdentity());
    const params = request.nextUrl.searchParams;
    if (view === "suppliers") {
      if (!supplierManagementEnabled() || selection.length > 1)
        throw new AuthorizationError("NOT_FOUND");
      requireCatalogManagementRead(actor, "suppliers");
      if (selection.length === 1) {
        const id = catalogManagementRouteId.safeParse(selection[0]);
        if (!id.success || params.size) return invalid({ request: ["invalid_selection"] });
        return await success((await createCatalogManagementReader(true)).supplierDetail(id.data));
      }
      return await parsedList(parseGridQuery(supplierManagementQuery, params), async (query) =>
        (await createCatalogManagementReader(true)).listSuppliers(query),
      );
    }
    if (view === "unit-compatibilities") {
      requireCatalogManagementRead(actor);
      return await parsedList(parseGridQuery(unitCompatibilityQuery, params), async (query) =>
        (await createCatalogManagementReader()).listUnitCompatibilities(query),
      );
    }
    if (view === "lookups" && selection.length === 0) {
      requireCatalogManagementRead(actor);
      if (params.get("kind") === "suppliers") {
        if (!supplierManagementEnabled()) throw new AuthorizationError("NOT_FOUND");
        requireCatalogManagementRead(actor, "suppliers");
        return await parsedList(parseGridQuery(supplierLookupQuery, params), async (query) =>
          (await createCatalogManagementReader(true)).lookupSuppliers(query),
        );
      }
      const query = parseGridQuery(catalogManagementLookupQuery, params);
      if (!query.ok) return invalid(query.fields);
      if (query.data.kind === "priceLists" || query.data.kind === "customers")
        requireCatalogManagementRead(
          actor,
          "prices",
          query.data.kind === "priceLists" ? "list" : "customer",
        );
      const reader = await createCatalogManagementReader();
      return await success(reader.lookup(query.data));
    }
    if (!Object.hasOwn(catalogManagementQueries, view) || selection.length > 1)
      throw new AuthorizationError("NOT_FOUND");
    const key = view as CatalogManagementView;
    const scope = requireCatalogManagementRead(actor, key);
    if (selection.length === 1) {
      const id = catalogManagementRouteId.safeParse(selection[0]);
      if (!id.success || params.size) return invalid({ request: ["invalid_selection"] });
      const reader = await createCatalogManagementReader();
      return await success(reader.detail[key](id.data, scope));
    }
    if (key === "prices") {
      const query = parseGridQuery(catalogManagementQueries.prices, params);
      if (!query.ok) return invalid(query.fields);
      const scoped = requireCatalogManagementRead(actor, key, query.data.scope);
      const reader = await createCatalogManagementReader();
      return await success(reader.list.prices(query.data, scoped));
    }
    // Keep each validated wire query correlated with its own repository method.
    switch (key) {
      case "categories":
        return await parsedList(
          parseGridQuery(catalogManagementQueries.categories, params),
          async (query) => (await createCatalogManagementReader()).list.categories(query, scope),
        );
      case "products":
        return await parsedList(
          parseGridQuery(catalogManagementQueries.products, params),
          async (query) => (await createCatalogManagementReader()).list.products(query, scope),
        );
      case "variants":
        return await parsedList(
          parseGridQuery(catalogManagementQueries.variants, params),
          async (query) => (await createCatalogManagementReader()).list.variants(query, scope),
        );
      case "units":
        return await parsedList(
          parseGridQuery(catalogManagementQueries.units, params),
          async (query) => (await createCatalogManagementReader()).list.units(query, scope),
        );
    }
  } catch (error) {
    const code = isAuthorizationError(error) ? error.code : "UNAVAILABLE";
    return Response.json({ ok: false, code }, { status: status[code], headers });
  }
}
