import { afterEach, describe, expect, it, vi } from "vitest";
import { createAuthenticationService } from "@/server/composition/authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
describe("development staff authentication", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("resolves the synthetic account in explicitly enabled development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_AUTH_ENABLED", "true");
    vi.stubEnv("DEV_AUTH_PROFILE", undefined);
    const service = createAuthenticationService();
    await expect(service.getCurrentIdentity()).resolves.toEqual({
      source: "development",
      user: {
        id: 1,
        name: "Development Super Admin",
        mobile: "09000000000",
        roles: ["Admin", "Seller"],
        isSuperAdmin: true,
        isActive: true,
      },
    });
  });

  it.each([
    ["seller", 2],
    ["seller2", 3],
  ] as const)("resolves %s as a seller without admin privileges", async (profile, id) => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_AUTH_ENABLED", "true");
    vi.stubEnv("DEV_AUTH_PROFILE", profile);
    await expect(createAuthenticationService().getCurrentIdentity()).resolves.toMatchObject({
      user: { id, roles: ["Seller"], isSuperAdmin: false },
    });
  });

  it.each([undefined, "", "false", "TRUE", "1", "true "])(
    "keeps development access closed with flag %j",
    async (flag) => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("DEV_AUTH_ENABLED", flag);
      const service = createAuthenticationService();
      await expect(service.getCurrentIdentity()).resolves.toBeNull();
    },
  );

  it.each(["production", "test", undefined])(
    "keeps access closed in %j even with the flag enabled",
    async (mode) => {
      vi.stubEnv("NODE_ENV", mode);
      vi.stubEnv("DEV_AUTH_ENABLED", "true");
      const service = createAuthenticationService();
      await expect(service.getCurrentIdentity()).resolves.toBeNull();
    },
  );
});
