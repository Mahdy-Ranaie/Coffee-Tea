import type { NextRequest } from "next/server";
import { customerMasterRead, customerMasterWrite } from "@/server/customers/customer-master-http";

/** Reads the bounded staff Customer master collection. */
export function GET(request: NextRequest) {
  return customerMasterRead(request);
}

/** Creates a standalone Customer record with independent create authority. */
export function POST(request: NextRequest) {
  return customerMasterWrite(request, "create");
}
