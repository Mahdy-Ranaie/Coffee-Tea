import { createDemoItemService } from "@/server/composition/demo";
import { demoGridResponse } from "./response";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export async function GET(request: Request) {
  return demoGridResponse(request, createDemoItemService());
}
