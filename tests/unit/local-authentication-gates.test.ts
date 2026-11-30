import { afterEach, describe, expect, it, vi } from "vitest";
import {
  allowsDevelopmentAuthentication,
  createAuthenticationService,
} from "@/server/composition/authentication";
import { getCredentialAuthentication } from "@/server/composition/session-authentication";

// TODO: Fake Data - Replace with real authentication and SQL Server.
describe("local authentication gates", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, "", "false", "TRUE", "1", "true "])(
    "denies the local provider with flag %j",
    async (flag) => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("DEV_AUTH_ENABLED", flag);
      vi.stubEnv("DEV_CREDENTIAL_AUTH_ENABLED", "true");
      await expect(createAuthenticationService().getCurrentIdentity()).resolves.toBeNull();
      await expect(getCredentialAuthentication("localhost")).resolves.toBeNull();
    },
  );

  it.each(["production", "test", undefined])(
    "denies the provider and protected identity in %j",
    async (mode) => {
      vi.stubEnv("NODE_ENV", mode);
      vi.stubEnv("DEV_AUTH_ENABLED", "true");
      vi.stubEnv("DEV_CREDENTIAL_AUTH_ENABLED", "true");
      await expect(createAuthenticationService().getCurrentIdentity()).resolves.toBeNull();
      await expect(getCredentialAuthentication("localhost")).resolves.toBeNull();
    },
  );

  it("allows only loopback hosts and requires the credential flag", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_AUTH_ENABLED", "true");
    vi.stubEnv("DEV_CREDENTIAL_AUTH_ENABLED", "false");
    for (const host of ["localhost:3000", "127.0.0.1:3101", "[::1]:3000"])
      expect(allowsDevelopmentAuthentication(host)).toBe(true);
    for (const host of [null, "localhost.example.com", "192.168.0.12:3000"])
      expect(allowsDevelopmentAuthentication(host)).toBe(false);
    await expect(getCredentialAuthentication("localhost")).resolves.toBeNull();
  });
});
