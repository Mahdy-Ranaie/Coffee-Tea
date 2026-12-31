import "server-only";
import type { CustomerMasterReader } from "@/application/interfaces/customer-master-reader";
import { AuthorizationError } from "@/application/services/authorization-service";
import { SqlServerCustomerMasterReader } from "@/infrastructure/persistence/repositories/sql-server/customer-master-reader";
import { restrictedPrimaryRuntimeConfigured } from "@/server/config/restricted-runtime";
import { getIsolatedRuntimeSql } from "./isolated-sql-server";

/** Customer master access requires verified deployment and the existing restricted runtime configuration. */
export function customerMasterEnabled(): boolean {
  return (
    process.env.PRODUCT_FLOW_CUSTOMER_MASTER_ENABLED === "1" && restrictedPrimaryRuntimeConfigured()
  );
}

/** Composes the Customer management read port through the restricted runtime pool only. */
export async function createCustomerMasterReader(): Promise<CustomerMasterReader> {
  if (!customerMasterEnabled()) throw new AuthorizationError("UNAVAILABLE");
  return new SqlServerCustomerMasterReader(await getIsolatedRuntimeSql());
}
