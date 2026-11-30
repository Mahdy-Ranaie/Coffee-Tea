import type { NextRequest } from "next/server";
import { authorizationList, authorizationMutation } from "@/server/authorization/http";

type Context = { params: Promise<{ operation: string }> };

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Serves an allowlisted authorization grid using current protected grants. */
export async function GET(request: NextRequest, { params }: Context) {
  return authorizationList(request, (await params).operation);
}

/** Dispatches an allowlisted, same-origin administrative action to its audited transaction. */
export async function POST(request: NextRequest, { params }: Context) {
  return authorizationMutation(request, (await params).operation);
}
