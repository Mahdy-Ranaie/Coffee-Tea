import type { IProvisioningTransaction } from "@/application/interfaces/account-provisioning-repository";
import type { DirectoryAccount } from "@/domain/entities/account";
import { normalizeAuthenticationMobile } from "@/application/validation/authentication";
import { AuthorizationError } from "./authorization-service";

/** Reserves a minimum customer record or confirms an explicitly reviewed, unowned matching record. */
export function reserveCustomer(
  tx: IProvisioningTransaction,
  name: string,
  mobile: string,
  active: boolean,
  reviewedId?: number,
) {
  const matches = tx
    .customers()
    .filter((record) => normalizeAuthenticationMobile(record.mobile) === mobile);
  if (matches.length === 0 && reviewedId === undefined) {
    const customer = tx.insertCustomer({
      name,
      mobile,
      active,
      type: "individual",
      group: "Retail",
      priceList: "retail",
      debt: "0",
      creditLimit: "0",
      offerBps: 0,
    });
    return { customerId: customer.id, reservedCustomer: true };
  }
  const [customer] = matches;
  if (
    matches.length !== 1 ||
    !customer.active ||
    reviewedId !== customer.id ||
    tx.authorization.snapshot().accounts.some((account) => account.customerId === customer.id)
  )
    throw new AuthorizationError("CONFLICT");
  return { customerId: customer.id, reservedCustomer: false };
}

/** Rechecks the reserved customer link before activation and opens new records to order selection. */
export function completeCustomerAssociation(
  tx: IProvisioningTransaction,
  account: DirectoryAccount,
  reserved: boolean,
) {
  const matching = tx
    .customers()
    .filter((record) => normalizeAuthenticationMobile(record.mobile) === account.mobile);
  const [customer] = matching;
  if (
    matching.length !== 1 ||
    customer.id !== account.customerId ||
    tx.authorization
      .snapshot()
      .accounts.some(({ id, customerId }) => id !== account.id && customerId === customer.id) ||
    (!reserved && !customer.active)
  )
    throw new AuthorizationError("CONFLICT");
  if (reserved) tx.saveCustomer({ ...customer, active: true });
}
