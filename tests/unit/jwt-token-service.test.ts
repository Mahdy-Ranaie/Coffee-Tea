import {
  SignJWT,
  UnsecuredJWT,
  decodeProtectedHeader,
  exportPKCS8,
  exportSPKI,
  generateKeyPair,
  type JWTHeaderParameters,
  type JWTPayload,
} from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { InvalidAccessTokenError } from "@/application/errors/invalid-access-token";
import type { IJwtTokenService } from "@/application/interfaces/jwt-token-service";
import { createJwtTokenService } from "@/server/composition/authentication";
import type { JwtEnvironment } from "@/server/config/jwt";

const issuer = "https://product-flow.example.test";
const audience = "product-flow-test";
const activeKeyId = "active-test";
const olderKeyId = "older-test";
const ttlSeconds = 300;
const issuedAt = Math.floor(Date.now() / 1000);
const tokenType = "product-flow-access+jwt";

let active: Awaited<ReturnType<typeof generateKeyPair>>;
let older: Awaited<ReturnType<typeof generateKeyPair>>;
let env: JwtEnvironment;
let service: IJwtTokenService;

beforeAll(async () => {
  [active, older] = await Promise.all([
    generateKeyPair("RS256", { extractable: true }),
    generateKeyPair("RS256", { extractable: true }),
  ]);
  const [signingPem, publicPem, olderPublicPem] = await Promise.all([
    exportPKCS8(active.privateKey),
    exportSPKI(active.publicKey),
    exportSPKI(older.publicKey),
  ]);
  env = {
    JWT_ISSUER: issuer,
    JWT_AUDIENCE: audience,
    JWT_ACCESS_TOKEN_TTL: String(ttlSeconds),
    JWT_ACTIVE_KEY_ID: activeKeyId,
    JWT_PRIVATE_KEY: signingPem.replace(/\n/g, "\\n"),
    JWT_PUBLIC_KEY: publicPem,
    JWT_PREVIOUS_PUBLIC_KEYS: JSON.stringify({ [olderKeyId]: olderPublicPem }),
  };
  service = await createJwtTokenService(env);
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
function signFixture(
  claims: JWTPayload = {},
  header: Partial<JWTHeaderParameters> = {},
  signingKey: CryptoKey | Uint8Array = active.privateKey,
) {
  return new SignJWT({
    sub: "42",
    sid: "session-test",
    iss: issuer,
    aud: audience,
    jti: "fixture-id",
    iat: issuedAt,
    exp: issuedAt + ttlSeconds,
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", typ: tokenType, kid: activeKeyId, ...header })
    .sign(signingKey);
}

describe("RS256 access token adapter", () => {
  it("signs with the active key and verifies the typed claims and lifetime", async () => {
    const identity = { sub: "42", sid: "session-test" };
    const token = await service.signAccessToken(identity);
    expect(decodeProtectedHeader(token)).toEqual({
      alg: "RS256",
      kid: activeKeyId,
      typ: tokenType,
    });

    const claims = await service.verifyAccessToken(token);
    expect(claims).toEqual({
      ...identity,
      iss: issuer,
      aud: audience,
      iat: expect.any(Number),
      exp: expect.any(Number),
      jti: expect.any(String),
    });
    expect(claims.exp - claims.iat).toBe(ttlSeconds);
    const next = await service.verifyAccessToken(await service.signAccessToken(identity));
    expect(next.jti).not.toBe(claims.jti);
  });

  it("verifies a previous key during rotation and rejects it once withdrawn", async () => {
    const token = await signFixture({}, { kid: olderKeyId }, older.privateKey);
    await expect(service.verifyAccessToken(token)).resolves.toMatchObject({ sid: "session-test" });
    const withoutPreviousKey = await createJwtTokenService({
      ...env,
      JWT_PREVIOUS_PUBLIC_KEYS: "{}",
    });
    await expect(withoutPreviousKey.verifyAccessToken(token)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it("rejects a signature from the wrong key and an unrecognized key ID", async () => {
    const wrongSignature = await signFixture({}, {}, older.privateKey);
    const wrongId = await signFixture({}, { kid: "unconfigured" });
    await expect(service.verifyAccessToken(wrongSignature)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
    await expect(service.verifyAccessToken(wrongId)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it("rejects an alternate algorithm and an unsigned token", async () => {
    const key = crypto.getRandomValues(new Uint8Array(32));
    const symmetric = await signFixture({}, { alg: "HS256" }, key);
    const unsigned = new UnsecuredJWT({ sub: "42", sid: "session-test" }).encode();
    await expect(service.verifyAccessToken(symmetric)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
    await expect(service.verifyAccessToken(unsigned)).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it.each([
    { reason: "expiration", claims: { iat: issuedAt - ttlSeconds - 1, exp: issuedAt - 1 } },
    {
      reason: "future issue time",
      claims: { iat: issuedAt + 60, exp: issuedAt + ttlSeconds + 60 },
    },
    { reason: "oversized lifetime", claims: { exp: issuedAt + ttlSeconds + 1 } },
    { reason: "issuer", claims: { iss: "https://other.example.test" } },
    { reason: "audience", claims: { aud: "unexpected" } },
    { reason: "multiple audiences", claims: { aud: [audience, "unexpected"] } },
    { reason: "missing session identifier", claims: { sid: undefined } },
    { reason: "empty subject", claims: { sub: "" } },
    { reason: "missing token identifier", claims: { jti: undefined } },
  ])(
    "rejects invalid $reason claims even with an otherwise valid signature",
    async ({ claims }) => {
      const token = await signFixture(claims);
      await expect(service.verifyAccessToken(token)).rejects.toBeInstanceOf(
        InvalidAccessTokenError,
      );
    },
  );

  it.each([
    { kid: undefined },
    { typ: "different+jwt" },
    { jku: "https://key-source.invalid/jwks" },
    { jwk: {} },
    { x5u: "" },
  ])("rejects an invalid protected header %j", async (header) => {
    await expect(service.verifyAccessToken(await signFixture({}, header))).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
  });

  it("rejects malformed tokens and refuses missing identity when signing", async () => {
    await expect(service.verifyAccessToken("malformed")).rejects.toBeInstanceOf(
      InvalidAccessTokenError,
    );
    await expect(service.signAccessToken({ sub: "", sid: "session-test" })).rejects.toThrow();
  });
});

describe("JWT initialization", () => {
  it("rejects missing configuration and TTLs outside the short-lived range", async () => {
    await expect(createJwtTokenService({})).rejects.toThrow(/Invalid JWT configuration/);
    await expect(createJwtTokenService({ ...env, JWT_ACCESS_TOKEN_TTL: "901" })).rejects.toThrow(
      /JWT_ACCESS_TOKEN_TTL/,
    );
  });

  it("rejects mismatched active keys and a duplicate verification key ID", async () => {
    const olderPem = await exportSPKI(older.publicKey);
    await expect(createJwtTokenService({ ...env, JWT_PUBLIC_KEY: olderPem })).rejects.toThrow(
      "Invalid JWT RSA key configuration.",
    );
    await expect(
      createJwtTokenService({
        ...env,
        JWT_PREVIOUS_PUBLIC_KEYS: JSON.stringify({ [activeKeyId]: olderPem }),
      }),
    ).rejects.toThrow("Invalid JWT_PREVIOUS_PUBLIC_KEYS configuration.");
  });
});
