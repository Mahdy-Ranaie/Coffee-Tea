import type { NextRequest } from "next/server";
import { catalogManagementGet } from "@/server/catalog/management-http";
import {
  categoryManagementWrite,
  unitManagementWrite,
  productVariantManagementWrite,
  priceManagementWrite,
  supplierManagementWrite,
} from "@/server/catalog/category-http";

/** Serves authorized catalog management lists, details and lookups. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ view: string; selection?: string[] }> },
) {
  const { view, selection = [] } = await params;
  return catalogManagementGet(request, view, selection);
}

/** Dispatches the approved create and move routes. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ view: string; selection?: string[] }> },
) {
  const { view, selection = [] } = await params;
  if (view === "prices") return priceManagementWrite(request, view, selection);
  if (view === "suppliers") return supplierManagementWrite(request, view, selection);
  return view === "units"
    ? unitManagementWrite(request, view, selection)
    : view === "products" || view === "variants"
      ? productVariantManagementWrite(request, view, selection)
      : categoryManagementWrite(request, view, selection);
}

/** Dispatches the approved metadata, conversion and Price amount routes. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ view: string; selection?: string[] }> },
) {
  const { view, selection = [] } = await params;
  if (view === "prices") return priceManagementWrite(request, view, selection);
  if (view === "suppliers") return supplierManagementWrite(request, view, selection);
  return view === "units"
    ? unitManagementWrite(request, view, selection)
    : view === "products" || view === "variants"
      ? productVariantManagementWrite(request, view, selection)
      : categoryManagementWrite(request, view, selection);
}

/** Dispatches the approved Unit and Price removal routes. */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ view: string; selection?: string[] }> },
) {
  const { view, selection = [] } = await params;
  if (view === "prices") return priceManagementWrite(request, view, selection);
  if (view !== "units") return new Response(null, { status: 405 });
  return unitManagementWrite(request, view, selection);
}
