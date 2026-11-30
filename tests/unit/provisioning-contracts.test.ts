import { describe, expect, it } from "vitest";
import { parseGridQuery } from "@/application/validation/grid-query";
import {
  accountAdminGridSchema,
  activationSchema,
  provisioningAdminSchemas,
  registrationSchema,
} from "@/application/validation/provisioning";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { provisioningPolicy } from "@/server/config/provisioning";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const credential = {
  mobile: "+989100000000",
  password: "test-password-only",
  confirmation: "test-password-only",
};

describe("account provisioning contracts", () => {
  it("sets independent approved verification and invitation deadlines", () => {
    expect(provisioningPolicy).toEqual({ verificationMs: 600_000, invitationMs: 86_400_000 });
  });

  it("allows password confirmation while rejecting authority and ownership fields in public inputs", () => {
    expect(activationSchema.safeParse(credential).success).toBe(true);
    expect(
      activationSchema.safeParse({ ...credential, confirmation: "other-password" }).success,
    ).toBe(false);
    for (const extra of [
      { customerId: 1 },
      { isSuperAdmin: true },
      { classification: "STAFF" },
      { roleIds: [201] },
    ]) {
      expect(
        registrationSchema.safeParse({ ...credential, name: "Fixture", ...extra }).success,
      ).toBe(false);
    }
  });

  it("strictly separates staff role selection, customer association and metadata updates", () => {
    const { mobile } = credential;
    expect(
      provisioningAdminSchemas["account.provisionStaff"].safeParse({
        name: "Fixture",
        mobile,
        roleIds: [],
      }).success,
    ).toBe(false);
    expect(
      provisioningAdminSchemas["account.provisionStaff"].safeParse({
        name: "Fixture",
        mobile,
        roleIds: [204, 204],
      }).success,
    ).toBe(false);
    expect(
      provisioningAdminSchemas["account.provisionCustomer"].safeParse({
        name: "Fixture",
        mobile,
        roleIds: [201],
      }).success,
    ).toBe(false);
    expect(
      provisioningAdminSchemas["account.update"].safeParse({ id: 1, name: "Fixture", mobile })
        .success,
    ).toBe(false);
  });

  it("only accepts bounded grid parameters and allowlisted administrative filters", () => {
    const query = new URLSearchParams({
      "filter.status": AccountStatus.ACTIVE,
      "filter.classification": AccountType.CUSTOMER,
    });
    expect(parseGridQuery(accountAdminGridSchema, query)).toMatchObject({ ok: true });
    for (const params of [
      "sortBy=mobile",
      "pageSize=1000",
      "page=1&page=2",
      "filter.passwordHash=hidden",
    ])
      expect(parseGridQuery(accountAdminGridSchema, new URLSearchParams(params)).ok).toBe(false);
  });
});
