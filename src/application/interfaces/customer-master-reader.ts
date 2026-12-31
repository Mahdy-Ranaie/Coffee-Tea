import type { CustomerMasterOption, CustomerMasterRow } from "@/application/dto/customer-master";
import type {
  CustomerMasterOptionsQuery,
  CustomerMasterQuery,
} from "@/application/validation/customer-master";
import type { GridPage } from "@/types/data-grid";

/** Read port for independently authorized staff Customer management. */
export interface CustomerMasterReader {
  /** Returns a bounded authorized page with an exact expected-state token and matching total. */
  read(query: CustomerMasterQuery): Promise<GridPage<CustomerMasterRow>>;
  /** Returns a bounded existing association selector without Customer personal details. */
  options(query: CustomerMasterOptionsQuery): Promise<GridPage<CustomerMasterOption>>;
}
