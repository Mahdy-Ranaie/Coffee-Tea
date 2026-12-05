import { describe, expect, it, vi } from "vitest";
import {
  guardedPasswordSignIn,
  type GuardedPasswordSignInRequest,
} from "../../src/infrastructure/persistence/guarded-password-sign-in";

const request: GuardedPasswordSignInRequest = {
  requestId: "2bfe0300-10e6-40c3-9919-18dc1983316e",
  issuedAtUtc: "2026-12-03T08:30:00.1234567",
  bindingDigest: new Uint8Array(32).fill(1),
  requestDigest: new Uint8Array(32).fill(2),
  keyVersion: 1,
  mobile: "+12025550199",
  password: "example-local-test-password",
  mobileDigest: new Uint8Array(32).fill(3),
  sourceDigest: new Uint8Array(32).fill(4),
  sessionReference: "test-session",
  successorDigest: new Uint8Array(32).fill(5),
};
const verifier = {
  contract_version: 1,
  outcome: 1,
  reason: "OK",
  resource_id: 7,
  verifier: "$argon2id$test",
  resource_version: 9007199254740993n,
  locked_until: null,
  source_count: null,
  window_ends_at: null,
};
const applied = {
  contract_version: 1,
  outcome: 1,
  reason: "OK",
  resource_id: 7,
  session_reference: request.sessionReference,
  expires_at: new Date("2026-12-05T00:00:00Z"),
};
const denied = { contract_version: 1, outcome: 2, reason: "UNAUTHENTICATED" };

describe("GWP-010 and GWP-011", () => {
  it("verifies inside the transaction and binds the exact credential version without sending the password", async () => {
    const $queryRaw = vi.fn().mockResolvedValueOnce([verifier]).mockResolvedValueOnce([applied]);
    const verifyPassword = vi.fn().mockResolvedValue(true);
    await expect(
      guardedPasswordSignIn({ $queryRaw }, { verifyPassword }, "dummy", request),
    ).resolves.toEqual(applied);
    expect(verifyPassword).toHaveBeenCalledExactlyOnceWith(verifier.verifier, request.password);
    expect($queryRaw.mock.calls[0]).toContain(request.requestId);
    expect($queryRaw.mock.calls[1]).toEqual(
      expect.arrayContaining([verifier.resource_version, true]),
    );
    expect($queryRaw.mock.calls.flat()).not.toContain(request.password);
    expect($queryRaw.mock.calls.flat()).not.toContain(verifier.verifier);
  });

  it("uses dummy verification for an unknown account and returns the recorded denial", async () => {
    const $queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        { ...verifier, resource_id: null, verifier: null, resource_version: null },
      ])
      .mockResolvedValueOnce([denied]);
    const verifyPassword = vi.fn().mockResolvedValue(true);
    await expect(
      guardedPasswordSignIn({ $queryRaw }, { verifyPassword }, "dummy", request),
    ).resolves.toEqual(denied);
    expect(verifyPassword).toHaveBeenCalledExactlyOnceWith("dummy", request.password);
    expect($queryRaw.mock.calls[1]).toContain(false);
  });

  it("rejects a fresh success for a different session so the caller can roll back", async () => {
    const $queryRaw = vi
      .fn()
      .mockResolvedValueOnce([verifier])
      .mockResolvedValueOnce([{ ...applied, session_reference: "different-session" }]);
    const verifyPassword = vi.fn().mockResolvedValue(true);
    await expect(
      guardedPasswordSignIn({ $queryRaw }, { verifyPassword }, "dummy", request),
    ).rejects.toThrow("verified binding");
  });
});
