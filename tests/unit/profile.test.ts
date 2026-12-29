import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import { AccountType } from "@/domain/entities/account";
import { CustomerStatus } from "@/domain/entities/status";
import { readOwnProfile } from "@/server/composition/profile";

const mocks = vi.hoisted(() => ({
  identity: vi.fn(),
  authorization: vi.fn(),
  sql: vi.fn(),
  query: vi.fn(),
  sqlSelected: vi.fn(),
}));
vi.mock("@/server/authorization/identity", () => ({ getCurrentIdentity: mocks.identity }));
vi.mock("@/server/authorization/current", () => ({ currentAuthorization: mocks.authorization }));
vi.mock("@/server/composition/isolated-sql-server", () => ({ getIsolatedRuntimeSql: mocks.sql }));
vi.mock("@/server/config/isolated-sql-server", () => ({ isolatedSqlSelected: mocks.sqlSelected }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error("Redirect " + url);
  },
  notFound: () => {
    throw new Error("Not found");
  },
}));

const customer: AuthenticatedIdentity["user"] = {
  id: 4,
  name: "Synthetic account",
  mobile: "+12025550103",
  accountType: AccountType.CUSTOMER,
  customerId: 1,
  roles: [],
  isActive: true,
  isSuperAdmin: false,
};

describe("personal profile request boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.identity.mockResolvedValue({ source: "session", user: customer });
    mocks.authorization.mockResolvedValue({
      user: customer,
      actions: new Set(["customer.dashboard"]),
    });
    mocks.sql.mockResolvedValue({ $queryRaw: mocks.query });
    mocks.sqlSelected.mockReturnValue(true);
  });

  it("redirects an unauthenticated or expired session before requesting SQL", async () => {
    mocks.identity.mockResolvedValue(null);
    await expect(readOwnProfile()).rejects.toThrow("Redirect /auth/login");
    expect(mocks.sql).not.toHaveBeenCalled();
  });

  it("denies staff without current staff-entry authorization", async () => {
    mocks.authorization.mockResolvedValue({
      user: {
        ...customer,
        accountType: AccountType.STAFF,
        customerId: undefined,
        isSuperAdmin: true,
      },
      actions: new Set(),
    });
    await expect(readOwnProfile()).rejects.toThrow("Not found");
    expect(mocks.sql).not.toHaveBeenCalled();
  });

  it.each([
    { actions: [], customerId: 1, isActive: true },
    { actions: ["customer.dashboard"], customerId: undefined, isActive: true },
    { actions: ["customer.dashboard"], customerId: 1, isActive: false },
  ])(
    "rejects an ineligible customer before querying the profile",
    async ({ actions, customerId, isActive }) => {
      mocks.authorization.mockResolvedValue({
        user: { ...customer, customerId, isActive },
        actions: new Set(actions),
      });
      await expect(readOwnProfile()).rejects.toThrow("Not found");
      expect(mocks.sql).not.toHaveBeenCalled();
    },
  );

  it("uses the current owned association and returns only allowlisted fields", async () => {
    mocks.authorization.mockResolvedValue({
      user: { ...customer, customerId: 2 },
      actions: new Set(["customer.dashboard"]),
    });
    mocks.query.mockResolvedValue([
      {
        name: customer.name,
        verifiedMobile: null,
        customerName: "Linked customer",
        customerCode: "C-2",
        internal: "hidden",
      },
    ]);
    await expect(readOwnProfile()).resolves.toEqual({
      name: customer.name,
      verifiedMobile: null,
      accountType: AccountType.CUSTOMER,
      customer: { name: "Linked customer", code: "C-2" },
    });
    expect(mocks.query.mock.calls[0].slice(2)).toEqual([
      CustomerStatus.ACTIVE.id,
      AccountType.CUSTOMER,
      2,
      4,
      "ACTIVE",
      AccountType.CUSTOMER,
      AccountType.STAFF,
      AccountType.CUSTOMER,
    ]);
  });

  it("denies fixture mode, missing SQL rows and repository errors without falling back", async () => {
    mocks.sqlSelected.mockReturnValueOnce(false);
    await expect(readOwnProfile()).rejects.toThrow("Not found");
    expect(mocks.sql).not.toHaveBeenCalled();
    mocks.query.mockResolvedValueOnce([]);
    await expect(readOwnProfile()).rejects.toThrow("Not found");
    mocks.query.mockRejectedValueOnce(new Error("Database unavailable"));
    await expect(readOwnProfile()).rejects.toThrow("Database unavailable");
  });
});
