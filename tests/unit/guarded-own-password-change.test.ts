import { expect, it, vi } from "vitest";
import {
  guardedOwnPasswordChange,
  type GuardedOwnPasswordChangeRequest,
} from "@/infrastructure/persistence/guarded-own-password-change";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const request: GuardedOwnPasswordChangeRequest = {
  requestId: "2bfe0300-10e6-40c3-9919-18dc1983316e",
  issuedAtUtc: "2026-12-03T08:30:00.1234567",
  bindingDigest: new Uint8Array(32).fill(1),
  requestDigest: new Uint8Array(32).fill(2),
  keyVersion: 1,
  actor: 7,
  session: "test-session",
  tokenExpiresAt: new Date("2026-12-03T08:45:00Z"),
  sourceKey: new Uint8Array(32).fill(3),
  accountKey: new Uint8Array(32).fill(4),
  currentPassword: "original-synthetic-password",
  newPassword: "replacement-synthetic-password",
};
const verifier = {
  contract_version: 1,
  outcome: 1,
  reason: "OK",
  resource_id: request.actor,
  resource_version: 9007199254740993n,
  verifier: "$argon2id$previous",
};
const success = {
  contract_version: 1,
  outcome: 1,
  reason: "OK",
  resource_id: request.actor,
  resource_version: verifier.resource_version + 1n,
};

it("sends a versioned verifier decision and new hash without sending plaintext or the stored hash", async () => {
  const $queryRaw = vi.fn().mockResolvedValueOnce([verifier]).mockResolvedValueOnce([success]);
  const secrets = {
    verifyPassword: vi.fn().mockResolvedValue(true),
    hashPassword: vi.fn().mockResolvedValue("$argon2id$new"),
  };
  await expect(guardedOwnPasswordChange({ $queryRaw }, secrets, request)).resolves.toEqual({
    ok: true,
  });
  expect($queryRaw.mock.calls[1]).toEqual(
    expect.arrayContaining([
      request.actor,
      request.session,
      verifier.resource_version,
      true,
      "$argon2id$new",
    ]),
  );
  for (const secret of [request.currentPassword, request.newPassword, verifier.verifier])
    expect($queryRaw.mock.calls.flat()).not.toContain(secret);
});

it("returns guarded rate or credential denials without creating a replacement hash", async () => {
  const rate = { contract_version: 1, outcome: 2, reason: "RATE_LIMITED" };
  const denied = { contract_version: 1, outcome: 2, reason: "CREDENTIAL_MISMATCH" };
  const $queryRaw = vi
    .fn()
    .mockResolvedValueOnce([rate])
    .mockResolvedValueOnce([verifier])
    .mockResolvedValueOnce([denied]);
  const secrets = { verifyPassword: vi.fn().mockResolvedValue(false), hashPassword: vi.fn() };
  await expect(guardedOwnPasswordChange({ $queryRaw }, secrets, request)).resolves.toMatchObject({
    code: "RATE_LIMITED",
  });
  expect(secrets.verifyPassword).not.toHaveBeenCalled();
  await expect(guardedOwnPasswordChange({ $queryRaw }, secrets, request)).resolves.toMatchObject({
    code: "INVALID_CREDENTIALS",
  });
  expect(secrets.hashPassword).not.toHaveBeenCalled();
  expect($queryRaw.mock.calls[2]).toEqual(expect.arrayContaining([false, null]));
});

it("throws on a mismatched guarded acknowledgement so the transaction can roll back", async () => {
  const $queryRaw = vi
    .fn()
    .mockResolvedValueOnce([verifier])
    .mockResolvedValueOnce([{ ...success, resource_id: 8 }]);
  const secrets = {
    verifyPassword: vi.fn().mockResolvedValue(true),
    hashPassword: vi.fn().mockResolvedValue("$argon2id$new"),
  };
  await expect(guardedOwnPasswordChange({ $queryRaw }, secrets, request)).rejects.toThrow(
    "verified session",
  );
});
