import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountType } from "@/domain/entities/account";
import {
  createDevelopmentAuthenticationService,
  developmentSessionSeconds,
  replaceDevelopmentSession,
} from "@/infrastructure/authentication/development";
import {
  allowsDevelopmentAuthentication,
  createAuthenticationService,
} from "@/server/composition/authentication";
import { createAccountReader } from "@/server/composition/accounts";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
describe("development browser authentication", () => {
  const readUsers = createAccountReader();
  const resolve = (token?: string) =>
    createDevelopmentAuthenticationService(readUsers, async () => token);

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("binds independent opaque sessions and invalidates only the old token on switch", async () => {
    const customer = replaceDevelopmentSession(4);
    const seller = replaceDevelopmentSession(2);
    expect(customer).not.toBe(seller);
    expect(customer).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await expect(resolve(customer).getCurrentIdentity()).resolves.toMatchObject({
      user: { id: 4, customerId: 1, accountType: AccountType.CUSTOMER, roles: ["Customer"] },
    });
    const accountant = replaceDevelopmentSession(6, seller);
    await expect(resolve(seller).getCurrentIdentity()).resolves.toBeNull();
    await expect(resolve(customer).getCurrentIdentity()).resolves.toMatchObject({
      user: { id: 4 },
    });
    await expect(resolve(accountant).getCurrentIdentity()).resolves.toMatchObject({
      user: { id: 6, accountType: AccountType.STAFF, roles: ["Accountant"] },
    });
  });

  it("rejects anonymous, unknown, expired and revoked-account sessions", async () => {
    await expect(resolve().getCurrentIdentity()).resolves.toBeNull();
    await expect(resolve("A".repeat(43)).getCurrentIdentity()).resolves.toBeNull();
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    const token = replaceDevelopmentSession(2);
    const unavailable = createDevelopmentAuthenticationService(
      async () => [],
      async () => token,
    );
    await expect(unavailable.getCurrentIdentity()).resolves.toBeNull();
    now.mockReturnValue(1_000_000 + developmentSessionSeconds * 1000);
    await expect(resolve(token).getCurrentIdentity()).resolves.toBeNull();
  });

  it.each([undefined, "", "false", "TRUE", "1", "true "])(
    "keeps development access closed with flag %j",
    async (flag) => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("DEV_AUTH_ENABLED", flag);
      await expect(createAuthenticationService().getCurrentIdentity()).resolves.toBeNull();
    },
  );

  it.each(["production", "test", undefined])(
    "denies access in %j even with the flag",
    async (mode) => {
      vi.stubEnv("NODE_ENV", mode);
      vi.stubEnv("DEV_AUTH_ENABLED", "true");
      await expect(createAuthenticationService().getCurrentIdentity()).resolves.toBeNull();
    },
  );

  it("only enables the provider for an explicit local host", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_AUTH_ENABLED", "true");
    expect(allowsDevelopmentAuthentication("localhost:3000")).toBe(true);
    expect(allowsDevelopmentAuthentication("127.0.0.1:3101")).toBe(true);
    expect(allowsDevelopmentAuthentication("[::1]:3000")).toBe(true);
    expect(allowsDevelopmentAuthentication("localhost.example.com")).toBe(false);
    expect(allowsDevelopmentAuthentication("192.168.0.12:3000")).toBe(false);
    expect(allowsDevelopmentAuthentication(null)).toBe(false);
  });
});
