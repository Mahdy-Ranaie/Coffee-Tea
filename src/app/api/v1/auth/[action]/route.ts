import type { NextRequest } from "next/server";
import { handleAuthenticationRequest } from "@/server/authentication/http";

/** Accepts versioned authentication mutations through the scoped server boundary. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  return handleAuthenticationRequest(request, action);
}
