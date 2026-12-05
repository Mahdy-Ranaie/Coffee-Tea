import { describe, expect, it, vi } from "vitest";
import { rotateGuardedRefresh } from "../../src/infrastructure/persistence/guarded-rotate-refresh";

const request = {
  requestId: "2bfe0300-10e6-40c3-9919-18dc1983316e",
  issuedAtUtc: "2026-12-03T08:30:00.1234567",
  bindingDigest: new Uint8Array(32).fill(1),
  requestDigest: new Uint8Array(32).fill(2),
  keyVersion: 1,
  presentedDigest: new Uint8Array(32).fill(3),
  successorDigest: new Uint8Array(32).fill(4),
};

describe("GWP-016 guarded refresh", () => {
  it("binds both digests and returns replay normally so the caller can commit revocation", async () => {
    const replay = { contract_version: 1, outcome: 2, reason: "REPLAY" };
    const $queryRaw = vi.fn(async () => [replay]);
    await expect(rotateGuardedRefresh({ $queryRaw }, request)).resolves.toEqual(replay);
    expect($queryRaw).toHaveBeenCalledExactlyOnceWith(
      expect.arrayContaining([expect.stringContaining("EXEC guarded.RotateRefresh")]),
      request.requestId,
      request.issuedAtUtc,
      request.bindingDigest,
      request.requestDigest,
      request.keyVersion,
      request.presentedDigest,
      request.successorDigest,
    );
  });

  it("rejects a malformed fresh success", async () => {
    const $queryRaw = vi.fn(async () => [{ contract_version: 1, outcome: 1, reason: "OK" }]);
    await expect(rotateGuardedRefresh({ $queryRaw }, request)).rejects.toThrow("result contract");
  });
});
