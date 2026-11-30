import type { NextRequest } from "next/server";
import { accountRead, accountWrite } from "@/server/provisioning/http";

type Context = { params: Promise<{ operation: string }> };

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Serves an independently authorized and bounded account administration view. */
export async function GET(request: NextRequest, { params }: Context) {
  return accountRead(request, (await params).operation);
}

/** Accepts an exact-origin account mutation under a trusted server action. */
export async function POST(request: NextRequest, { params }: Context) {
  return accountWrite(request, (await params).operation);
}
