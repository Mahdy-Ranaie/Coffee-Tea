"use server";

import type { DemoLabelUpdate } from "@/application/dto/demo";
import { createDemoItemService } from "@/server/composition/demo";
import type { ApiResult } from "@/types/api";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Delegates a demo label update to the application and maps unexpected failures to a safe result. */
export async function updateDemoLabel(input: unknown): Promise<ApiResult<DemoLabelUpdate>> {
  try {
    return await createDemoItemService().updateSampleLabel(input);
  } catch {
    console.error("Unable to save synthetic label.");
    return { ok: false, error: { code: "INTERNAL_ERROR" } };
  }
}
