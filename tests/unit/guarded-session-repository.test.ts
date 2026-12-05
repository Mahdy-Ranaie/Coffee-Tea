import { describe, expect, it, vi } from "vitest";
import { AccountType } from "../../src/domain/entities/account";
import { resolveGuardedSession } from "../../src/infrastructure/persistence/guarded-session-repository";

const binding = { accountId: 7, sessionReference: "trusted-session" };
const expires = new Date("2026-12-05T10:00:00Z");
const row = {
  contract_version: 1,
  outcome: 1,
  reason: "OK",
  resource_id: binding.accountId,
  type_code: AccountType.STAFF,
  session_reference: binding.sessionReference,
  expires_at: expires,
};

describe("GWP-009 session resolution", () => {
  it("binds the verified subject and reference on the supplied transaction", async () => {
    const $queryRaw = vi.fn(async () => [row]);
    await expect(resolveGuardedSession({ $queryRaw }, binding)).resolves.toEqual({
      ...binding,
      accountType: AccountType.STAFF,
      expiresAt: expires.getTime(),
    });
    expect($queryRaw).toHaveBeenCalledExactlyOnceWith(
      expect.arrayContaining([expect.stringContaining("EXEC guarded.ResolveSession")]),
      binding.accountId,
      binding.sessionReference,
    );
  });

  it("returns no session for the procedure's unauthenticated result", async () => {
    const $queryRaw = vi.fn(async () => [
      { contract_version: 1, outcome: 3, reason: "UNAUTHENTICATED" },
    ]);
    await expect(resolveGuardedSession({ $queryRaw }, binding)).resolves.toBeUndefined();
  });

  it("rejects a successful row bound to another subject", async () => {
    const $queryRaw = vi.fn(async () => [{ ...row, resource_id: 8 }]);
    await expect(resolveGuardedSession({ $queryRaw }, binding)).rejects.toThrow("verified binding");
  });

  it("rejects an unsupported response version", async () => {
    const $queryRaw = vi.fn(async () => [{ ...row, contract_version: 2 }]);
    await expect(resolveGuardedSession({ $queryRaw }, binding)).rejects.toThrow("result contract");
  });
});
