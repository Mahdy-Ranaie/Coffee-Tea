import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { digestGuardedRequest } from "../../src/infrastructure/authentication/guarded-request-digests";

const key = new Uint8Array(32).fill(27);
const original = {
  requestId: "2bfe0300-10e6-40c3-9919-18dc1983316e",
  issuedAtUtc: "2026-12-03T08:30:00.1234567",
  procedureId: 11,
  keyVersion: 1,
};

describe("ADR-26 guarded request digests", () => {
  it("uses the distinct approved domains, stable field ordering and lossless primitive encodings", () => {
    const operation = { z: 9007199254740993n, a: new Uint8Array([0, 255]) };
    const authority = { subject: 7 };
    const issuedAt = original.issuedAtUtc + "Z";
    const expectedBinding = createHmac("sha256", key)
      .update(
        'db-access-002/binding/v1\0{"authority":{"subject":7},"issuedAt":"' +
          issuedAt +
          '","procedureId":11,"requestId":"' +
          original.requestId +
          '"}',
      )
      .digest();
    const expectedRequest = createHmac("sha256", key)
      .update(
        'db-access-002/request/v1\0{"bindingDigest":"' +
          expectedBinding.toString("hex") +
          '","issuedAt":"' +
          issuedAt +
          '","keyVersion":1,"operation":{"a":"00ff","z":"9007199254740993"},"procedureId":11,"requestId":"' +
          original.requestId +
          '"}',
      )
      .digest();
    expect(digestGuardedRequest(key, original, authority, operation)).toEqual({
      ...original,
      bindingDigest: expectedBinding,
      requestDigest: expectedRequest,
    });
  });

  it("distinguishes omitted fields, nulls and reordered arrays", () => {
    const digest = (operation: Parameters<typeof digestGuardedRequest>[3]) =>
      digestGuardedRequest(key, original, null, operation).requestDigest;
    expect(digest({ fields: [1, 2] })).not.toEqual(digest({ fields: [2, 1] }));
    expect(digest({})).not.toEqual(digest({ field: null }));
  });
});
