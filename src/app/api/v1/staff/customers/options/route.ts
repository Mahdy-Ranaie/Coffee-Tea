import type { NextRequest } from "next/server";
import { customerMasterRead } from "@/server/customers/customer-master-http";

/** Returns bounded existing group or price-list associations. */
export function GET(request: NextRequest) {
  return customerMasterRead(request, true);
}
