import { NextRequest, NextResponse } from "next/server";
import {
  developmentSessionCookie,
  developmentSessionSeconds,
  replaceDevelopmentSession,
} from "@/infrastructure/authentication/development";
import { identityDashboard } from "@/server/authorization/identity";
import {
  allowsDevelopmentAuthentication,
  getDevelopmentIdentities,
} from "@/server/composition/authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Starts or switches an eligible browser session after validating the local request origin. */
export async function POST(request: NextRequest) {
  const host = request.headers.get("host");
  if (!allowsDevelopmentAuthentication(host)) return new Response(null, { status: 404 });
  const { protocol } = request.nextUrl;
  if (request.headers.get("origin") !== protocol + "//" + host?.toLowerCase()) {
    return new Response(null, { status: 403 });
  }
  const form = await request.formData().catch(() => null);
  const selection = form?.get("identity");
  const user = (await getDevelopmentIdentities()).find(
    (candidate) => String(candidate.id) === selection,
  );
  if (!user) return new Response(null, { status: 400 });

  const token = replaceDevelopmentSession(
    user.id,
    request.cookies.get(developmentSessionCookie)?.value,
  );
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: identityDashboard(user), "Cache-Control": "private, no-store" },
  });
  response.cookies.set(developmentSessionCookie, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: protocol === "https:",
    path: "/",
    maxAge: developmentSessionSeconds,
  });
  return response;
}
