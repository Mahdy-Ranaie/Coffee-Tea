import { describe, expect, it } from "vitest";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import { AccountType } from "@/domain/entities/account";
import { AuthorizationDirectory } from "@/application/services/authorization-directory";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import {
  AuthorizationService,
  hasValidActionMappings,
} from "@/application/services/authorization-service";
import { createAuthorizationSeed } from "@/infrastructure/persistence/repositories/in-memory/authorization-seed";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const references = [
  { id: 21, code: AccountType.STAFF, isSystem: true, isActive: true },
  { id: 22, code: AccountType.CUSTOMER, isSystem: true, isActive: true },
] as const;
const staff = {
  id: 1,
  name: "Test staff",
  mobile: "09000000000",
  accountTypeId: 21,
  roleIds: [11],
  isActive: true,
  isSuperAdmin: true,
};
const seed = createAuthorizationSeed(
  [staff],
  [{ id: 11, code: "Seller", accountTypeId: 21, isActive: true }],
  "2026-11-30T12:00:00Z",
);
const directory = new AuthorizationDirectory({ list: async () => references });
const identity: AuthenticatedIdentity = {
  source: "session",
  user: {
    id: staff.id,
    name: staff.name,
    mobile: staff.mobile,
    accountType: AccountType.STAFF,
    roles: ["Seller"],
    isActive: true,
    isSuperAdmin: true,
  },
};

describe("executable action registry", () => {
  it("rejects missing, duplicate, unknown and inconsistent action mappings", () => {
    const [first, ...rest] = seed.actions;
    expect(hasValidActionMappings(seed)).toBe(true);
    for (const broken of [
      rest,
      [rest[0], ...rest],
      [{ ...first, code: "future.unimplemented" }, ...rest],
      [{ ...first, permissionId: -1 }, ...rest],
    ])
      expect(hasValidActionMappings({ ...seed, actions: broken })).toBe(false);
  });

  it("denies unknown, inactive and unavailable actions even for the verified Super Admin", async () => {
    const actions = seed.actions.map((action) =>
      action.code === "order.create" ? { ...action, isActive: false } : action,
    );
    const blocked = new AuthorizationService(
      { read: async () => ({ ...seed, actions }) },
      directory,
    );
    await expect(blocked.require(null, "role.create")).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
    await expect(blocked.require(identity, "order.create")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      blocked.require(identity, "future.unimplemented" as AuthorizationAction),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const broken = new AuthorizationService(
      {
        read: async () => {
          throw new Error("Reader unavailable");
        },
      },
      directory,
    );
    await expect(broken.require(identity, "role.create")).rejects.toMatchObject({
      code: "UNAVAILABLE",
    });
  });

  it("preserves baseline authorization before account extension mappings exist", async () => {
    const actions = seed.actions.filter(
      ({ code }) =>
        code !== "account.authorizeAssistedActivation" &&
        code !== "account.restorePendingActivation",
    );
    const baseline = { ...seed, actions };
    expect(hasValidActionMappings(baseline)).toBe(true);
    const service = new AuthorizationService({ read: async () => baseline }, directory);
    await expect(service.require(identity, "account.reactivate")).resolves.toBeDefined();
    await expect(
      service.require(identity, "account.restorePendingActivation"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("uses current account role links and flags instead of stale identity roles", async () => {
    const accounts = seed.accounts.map((account) => ({ ...account, isSuperAdmin: false }));
    const service = new AuthorizationService(
      { read: async () => ({ ...seed, accounts }) },
      directory,
    );
    await expect(service.require(identity, "role.create")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(service.require(identity, "order.create")).resolves.toMatchObject({
      user: { isSuperAdmin: false, accountType: AccountType.STAFF },
    });
    const invalid = new AuthorizationService(
      {
        read: async () => ({
          ...seed,
          userRoles: [...seed.userRoles, { ...seed.userRoles[0], id: 999 }],
        }),
      },
      directory,
    );
    await expect(invalid.require(identity, "order.create")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
