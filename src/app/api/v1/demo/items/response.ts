import "server-only";

import type { IDemoItemService } from "@/application/interfaces/demo-item-service";
import { demoGridQuery } from "@/application/validation/demo";
import { parseGridQuery } from "@/application/validation/grid-query";
import type { DemoItem } from "@/domain/entities/demo-item";
import type { ApiResult } from "@/types/api";
import type { GridPage } from "@/types/data-grid";
function gridResponse(payload: ApiResult<GridPage<DemoItem>>, status: number) {
  return Response.json(payload, { status, headers: { "Cache-Control": "private, no-store" } });
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export async function demoGridResponse(request: Request, service: Pick<IDemoItemService, "list">) {
  const result = parseGridQuery(demoGridQuery, new URL(request.url).searchParams);
  if (!result.ok) {
    return gridResponse(
      { ok: false, error: { code: "INVALID_INPUT", fields: result.fields } },
      400,
    );
  }

  const { "filter.category": category, "filter.status": status, ...options } = result.data;
  try {
    const data = await service.list({ ...options, filters: { category, status } });
    return gridResponse({ ok: true, data }, 200);
  } catch {
    console.error("Unable to list synthetic demo records.");
    return gridResponse({ ok: false, error: { code: "INTERNAL_ERROR" } }, 500);
  }
}
