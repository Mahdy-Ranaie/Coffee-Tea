import type { NextRequest } from "next/server";
import { catalogManagementGet } from "@/server/catalog/management-http";

/** Lists approved compatibility pairs using current staff catalog read authority. */
export async function GET(request: NextRequest) {
  return catalogManagementGet(request, "unit-compatibilities", []);
}
