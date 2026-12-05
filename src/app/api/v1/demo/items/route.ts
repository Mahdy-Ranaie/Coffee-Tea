import { createDemoItemService } from "@/server/composition/demo";
import { demoGridResponse } from "./response";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export async function GET(request: Request) {
  if (isolatedSqlSelected()) return new Response(null, { status: 404 });
  return demoGridResponse(request, createDemoItemService());
}
