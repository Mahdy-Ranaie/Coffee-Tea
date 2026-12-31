import type { NextRequest } from "next/server";
import { customerMasterWrite } from "@/server/customers/customer-master-http";

/** Updates only approved existing columns under the exact route identity and expected state. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return customerMasterWrite(request, "update", (await params).id);
}
