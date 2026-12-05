import { describe, expect, it, vi } from "vitest";
import {
  readGuardedReceipt,
  type GuardedReceiptClient,
  type GuardedReceiptRequest,
} from "../../src/infrastructure/persistence/guarded-receipt-repository";

const request: GuardedReceiptRequest = {
  requestId: "2bfe0300-10e6-40c3-9919-18dc1983316e",
  issuedAtUtc: "2026-12-03T08:30:00.1234567",
  procedureId: 17,
  bindingDigest: new Uint8Array(32),
  requestDigest: new Uint8Array(32).fill(1),
  keyVersion: 1,
};

const receipt = {
  contract_version: 1,
  outcome: 1,
  reason: "OK",
  reconciled: true,
  resource_id: 17,
  resource_version: 9007199254740993n,
};

function transaction(rows: unknown) {
  const query = vi.fn(async () => rows);
  const opened = vi.fn();
  const client: GuardedReceiptClient = {
    $transaction(work, options) {
      opened(options);
      return work({ $queryRaw: query });
    },
  };
  return { query, opened, client };
}

describe("GWP-025 receipt reconciliation", () => {
  it("binds the original envelope and preserves timestamp and bigint precision", async () => {
    const { query, opened, client } = transaction([receipt]);
    await expect(readGuardedReceipt(client, request)).resolves.toEqual(receipt);
    expect(opened).toHaveBeenCalledExactlyOnceWith({ isolationLevel: "Serializable" });
    expect(query).toHaveBeenCalledExactlyOnceWith(
      expect.arrayContaining([expect.stringContaining("EXEC guarded.ReadOperationReceipt")]),
      request.requestId,
      request.issuedAtUtc,
      request.procedureId,
      request.bindingDigest,
      request.requestDigest,
      request.keyVersion,
    );
  });

  it("returns a missing receipt as a lookup rejection", async () => {
    const missing = { contract_version: 1, outcome: 3, reason: "NOT_FOUND" };
    await expect(readGuardedReceipt(transaction([missing]).client, request)).resolves.toEqual(
      missing,
    );
  });

  it.each([
    { rows: [] },
    { rows: [receipt, receipt] },
    { rows: [{ ...receipt, contract_version: 2 }] },
    { rows: [{ ...receipt, reason: "UNKNOWN" }] },
  ])("rejects malformed or unsupported results", async ({ rows }) => {
    await expect(readGuardedReceipt(transaction(rows).client, request)).rejects.toThrow(
      "Unexpected guarded receipt result contract.",
    );
  });

  it("rejects a verifier procedure ID before querying", async () => {
    const { query, opened, client } = transaction([]);
    await expect(readGuardedReceipt(client, { ...request, procedureId: 13 })).rejects.toThrow(
      "Invalid guarded receipt request.",
    );
    expect(query).not.toHaveBeenCalled();
    expect(opened).not.toHaveBeenCalled();
  });
});
