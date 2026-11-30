import type { NextRequest } from "next/server";
import { publicProvisioning } from "@/server/provisioning/http";

type Context = { params: Promise<{ purpose: string; operation: string }> };

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Accepts same-origin registration or activation steps with purpose-bound browser proofs. */
export async function POST(request: NextRequest, { params }: Context) {
  const { purpose, operation } = await params;
  return publicProvisioning(request, purpose, operation);
}
