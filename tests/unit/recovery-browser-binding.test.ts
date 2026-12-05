import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { digestRecoveryBrowserBinding } from "../../src/infrastructure/authentication/recovery-browser-binding";

const key = Buffer.alloc(32, 1);
const keys = new Map([
  [1, key],
  [2, Buffer.alloc(32, 2)],
]);
const context = {
  challengeReference: "challenge",
  nonce: Buffer.alloc(32, 3).toString("base64url"),
  keyVersion: 1,
};

describe("F12 recovery browser binding", () => {
  it("uses the ordered contract payload and the original key version", () => {
    const expected = createHmac("sha256", key)
      .update(
        'db-access-003/recovery-browser-binding/v1\0{"challengeReference":"challenge","nonce":"' +
          context.nonce +
          '","purpose":"recovery"}',
      )
      .digest();
    expect(digestRecoveryBrowserBinding(context, keys)).toEqual(expected);
    expect(digestRecoveryBrowserBinding({ ...context, keyVersion: 2 }, keys)).not.toEqual(expected);
  });

  it("rejects a retired key instead of trying an active key", () => {
    expect(() => digestRecoveryBrowserBinding({ ...context, keyVersion: 3 }, keys)).toThrow(
      "key is unavailable",
    );
  });
});
