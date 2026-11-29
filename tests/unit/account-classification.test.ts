import { describe, expect, it } from "vitest";
import { AccountClassificationService } from "@/application/services/account-classification-service";
import { canManageOrders, canSell } from "@/application/services/order-service";
import {
  AccountType,
  type AccountTypeReference,
  type Role,
  type User,
} from "@/domain/entities/account";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const types: AccountTypeReference[] = [
  { id: 704, code: AccountType.CUSTOMER, isSystem: true, isActive: true },
  { id: 530, code: AccountType.STAFF, isSystem: true, isActive: true },
];
const roles: Role[] = [
  { id: 8, code: "Seller", accountTypeId: 530, isActive: true },
  { id: 9, code: "Customer", accountTypeId: 704, isActive: true },
  { id: 10, code: "Retired", accountTypeId: 530, isActive: false },
  { id: 11, code: "Admin", accountTypeId: 704, isActive: true },
];
const staff: User = {
  id: 1,
  name: "Test Account",
  mobile: "09000000000",
  accountTypeId: 530,
  roleIds: [8],
  isSuperAdmin: true,
  isActive: true,
};
const customer: User = { ...staff, id: 2, accountTypeId: 704, roleIds: [9], isSuperAdmin: false };

describe("account classification", () => {
  const classification = new AccountClassificationService({ list: async () => types });

  it("uses stable codes for permissions regardless of reference row IDs", async () => {
    const [seller, buyer] = await classification.resolveUsers([staff, customer], roles);
    expect(seller).toMatchObject({
      id: staff.id,
      accountType: AccountType.STAFF,
      roles: ["Seller"],
    });
    expect(buyer).toMatchObject({
      id: customer.id,
      accountType: AccountType.CUSTOMER,
      roles: ["Customer"],
    });
    expect(canSell(seller)).toBe(true);
    expect(canManageOrders(seller)).toBe(true);
    const forgedBuyer = { ...buyer, roles: ["Admin", "Seller"], isSuperAdmin: true };
    expect(canManageOrders(forgedBuyer)).toBe(false);
    expect(canSell(forgedBuyer)).toBe(false);
  });

  it.each([
    { ...staff, accountTypeId: 999 },
    { ...staff, roleIds: [8, 9] },
    { ...staff, roleIds: [10] },
    { ...staff, roleIds: [999] },
    { ...staff, isActive: false },
    { ...staff, customerId: 1 },
    { ...customer, isSuperAdmin: true },
    { ...customer, roleIds: [11] },
  ])("excludes ineligible account records %#", async (user) => {
    await expect(classification.resolveUsers([user], roles)).resolves.toEqual([]);
  });

  it("excludes accounts bound to an inactive reference", async () => {
    const service = new AccountClassificationService({
      list: async () =>
        types.map((type) => ({ ...type, isActive: type.code !== AccountType.STAFF })),
    });
    await expect(service.resolveUsers([staff, customer], roles)).resolves.toMatchObject([
      { id: customer.id },
    ]);
  });

  it.each(
    [
      [types[0]],
      [types[0], { ...types[1], id: types[0].id }],
      [{ ...types[0], code: "UNKNOWN" as AccountType }, types[1]],
      [{ ...types[0], isSystem: false as true }, types[1]],
    ].map((records) => ({ records })),
  )("rejects inconsistent system reference data %#", async ({ records }) => {
    const service = new AccountClassificationService({ list: async () => records });
    await expect(service.resolveUsers([staff], roles)).rejects.toThrow(
      "Invalid account type reference data.",
    );
  });
});
