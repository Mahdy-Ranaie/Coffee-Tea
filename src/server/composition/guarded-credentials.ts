import "server-only";
import { accountExtensionsEnabled } from "@/server/config/account-extensions";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { ProvisioningPurpose } from "@/application/interfaces/account-provisioning-repository";
import { activationSchema, registrationSchema } from "@/application/validation/provisioning";
import { AuthorizationError } from "@/application/services/authorization-service";
import { Prisma } from "@prisma/client";
import type {
  AuthenticatedIdentity,
  AuthenticationContext,
  OwnPasswordChangeResult,
  OtpLoginInput,
  PasswordLoginInput,
} from "@/application/dto/authentication";
import { InvalidAccessTokenError } from "@/application/errors/invalid-access-token";
import type {
  IAuthenticationSecrets,
  IOtpDelivery,
} from "@/application/interfaces/authentication-security";
import type { IJwtTokenService } from "@/application/interfaces/jwt-token-service";
import { authenticationRateKey } from "@/application/services/authentication-limits";
import {
  isOpaqueAuthenticationToken,
  type SessionOutcome,
} from "@/application/services/authentication-sessions";
import {
  authenticationMobileSchema,
  otpLoginSchema,
  passwordLoginSchema,
  resetPasswordSchema,
  changeOwnPasswordSchema,
} from "@/application/validation/authentication";
import { z } from "zod";
import {
  digestGuardedRequest,
  type GuardedCanonicalValue,
} from "@/infrastructure/authentication/guarded-request-digests";
import { guardedPasswordSignIn } from "@/infrastructure/persistence/guarded-password-sign-in";
import { guardedOwnPasswordChange } from "@/infrastructure/persistence/guarded-own-password-change";
import { revokeGuardedSession } from "@/infrastructure/persistence/guarded-revoke-session";
import { rotateGuardedRefresh } from "@/infrastructure/persistence/guarded-rotate-refresh";
import { resolveGuardedSession } from "@/infrastructure/persistence/guarded-session-repository";
import { authenticationPolicy } from "@/server/config/authentication";
import { digestRecoveryBrowserBinding } from "@/infrastructure/authentication/recovery-browser-binding";

/** Server-trusted dependencies for guarded authentication operations. */
export interface GuardedCredentialsDependencies {
  writer: {
    /** Runs server-verified work inside the restricted serializable writer transaction. */
    $transaction<T>(
      work: (transaction: Prisma.TransactionClient) => Promise<T>,
      options: { isolationLevel: "Serializable"; timeout: number },
    ): Promise<T>;
  };
  jwt: IJwtTokenService;
  secrets: IAuthenticationSecrets;
  receiptKey: Uint8Array;
  receiptKeyVersion: number;
  dummyPasswordHash: string;
  /** Loads current SQL account eligibility and role codes through the restricted runtime reader. */
  findAccount(id: number): Promise<AuthenticatedIdentity["user"] | undefined>;
}

const invalid = { ok: false, code: "INVALID_CREDENTIALS" } as const;
const unavailable = { ok: false, code: "UNAVAILABLE" } as const;
const serializable = { isolationLevel: "Serializable", timeout: 10000 } as const;
const otpHeader = {
  contract_version: z.literal(1),
  outcome: z.literal(1),
  reason: z.literal("OK"),
};
const otpDenial = z.object({
  contract_version: z.literal(1),
  outcome: z.union([z.literal(2), z.literal(3)]),
  reason: z.enum(["RATE_LIMITED", "UNAUTHENTICATED", "INVALID_INPUT", "EXPIRED", "CONFLICT"]),
});
const otpIssue = z.union([
  z.object({
    ...otpHeader,
    challenge_reference: z.string(),
    expires_at: z.date(),
    deliver: z.boolean(),
  }),
  otpDenial,
]);
const otpVerifier = z.union([
  z.object({
    ...otpHeader,
    challenge_id: z.int().positive(),
    user_id: z.int().positive().nullable(),
    invitation_revision: z.int().positive().nullable(),
    key_id: z.string(),
    verifier: z.instanceof(Uint8Array),
  }),
  otpDenial,
]);
const otpSession = z.union([
  z.object({
    ...otpHeader,
    resource_id: z.int().positive(),
    session_reference: z.string(),
    expires_at: z.date(),
  }),
  otpDenial,
]);
const otpRecovery = z.union([
  z.object({
    ...otpHeader,
    resource_id: z.int().positive().nullable(),
    session_reference: z.null(),
    expires_at: z.date(),
  }),
  otpDenial,
]);
const recoveryRead = z.union([
  z.object({
    ...otpHeader,
    resource_version: z.bigint().nonnegative(),
    mobile: authenticationMobileSchema,
  }),
  otpDenial,
]);
const recoveryWrite = z.union([
  z.object({
    ...otpHeader,
    resource_id: z.int().positive(),
    resource_version: z.bigint().nonnegative(),
  }),
  otpDenial,
]);
const browserCookie = z.tuple([
  z.base64url().length(43),
  z.base64url().length(43),
  z.string().regex(/^[1-9]\d{0,4}$/),
]);
const keyIdSchema = z.string().regex(/^[A-Za-z0-9._-]{1,100}$/);
const proofCookie = z.object({
  token: z.base64url().length(43),
  target: z.int().positive().nullable(),
  revision: z.int().positive().nullable(),
  mobile: authenticationMobileSchema,
});
const provisioningResult = z.union([
  z.object({ ...otpHeader, resource_id: z.int().positive() }),
  otpDenial,
]);

/** Binds public provisioning proof to the original browser challenge and purpose. */
function provisioningBinding(
  purpose: ProvisioningPurpose,
  reference: string,
  nonce: string,
  key: Uint8Array,
) {
  return createHmac("sha256", key)
    .update("db-access-002/provisioning-browser/v1\0")
    .update(JSON.stringify([purpose, reference, nonce]))
    .digest();
}

/** Authenticates the verified mobile and invitation stored with the opaque grant. */
function signProvisioningClaim(binding: Uint8Array, value: string, key: Uint8Array) {
  return createHmac("sha256", key)
    .update("db-access-002/provisioning-claim/v1\0")
    .update(binding)
    .update(value)
    .digest();
}

/** Approved OTP custody and delivery dependencies. */
export interface GuardedOtpDependencies {
  activeKeyId: string;
  keys: ReadonlyMap<string, IAuthenticationSecrets>;
  delivery: IOtpDelivery;
}

/** Separate server-owned recovery binding keys and the active positive version. */
export interface GuardedRecoveryDependencies extends GuardedOtpDependencies {
  bindingKeys: ReadonlyMap<number, Uint8Array>;
  bindingVersion: number;
}

/** Validates the versioned single-row contract without including verifier values in errors. */
function otpRow<T>(schema: z.ZodType<T>, rows: unknown): T {
  const parsed = z.tuple([schema]).safeParse(rows);
  if (!parsed.success) throw new Error("Unexpected guarded OTP result contract.");
  return parsed.data[0];
}

/**
 * Coordinates password and session operations through ADR-26 procedures.
 * The server publishes credentials only after the writer transaction commits.
 * OTP and account provisioning use their own approved guarded operations.
 */
export class GuardedCredentials {
  /** Receives trusted server keys, readers and the verified restricted writer. */
  constructor(private readonly dependencies: GuardedCredentialsDependencies) {}

  /** Verifies password material and persists the session using one writer transaction. */
  async loginWithPassword(
    input: PasswordLoginInput,
    context: AuthenticationContext,
  ): Promise<SessionOutcome> {
    const parsed = passwordLoginSchema.safeParse(input);
    if (!parsed.success) return invalid;
    const { mobile, password } = parsed.data;
    const { secrets, writer, dummyPasswordHash } = this.dependencies;
    const refresh = secrets.opaqueToken();
    const session = secrets.opaqueToken();
    const successorDigest = Buffer.from(secrets.tokenHash(refresh), "hex");
    const mobileDigest = Buffer.from(
      authenticationRateKey(secrets, "password-mobile", mobile),
      "hex",
    );
    const sourceDigest = Buffer.from(
      authenticationRateKey(secrets, "password-source", context.source),
      "hex",
    );
    const result = await writer.$transaction(async (transaction) => {
      const request = await this.envelope(
        transaction,
        11,
        { mobile, sourceDigest },
        { mobile, password, mobileDigest, sourceDigest, session, successorDigest },
      );
      return guardedPasswordSignIn(transaction, secrets, dummyPasswordHash, {
        ...request,
        mobile,
        password,
        mobileDigest,
        sourceDigest,
        sessionReference: session,
        successorDigest,
      });
    }, serializable);
    if ("session_reference" in result)
      return this.issue(result.resource_id, result.session_reference, result.expires_at, refresh);
    if ("reconciled" in result && result.outcome === 1) return unavailable;
    return result.reason === "RATE_LIMITED" ? { ok: false, code: "RATE_LIMITED" } : invalid;
  }

  /** Requests and delivers a SQL-backed sign-in challenge after commit. */
  requestLoginOtp(input: string, source: string, otp: GuardedOtpDependencies) {
    return this.requestOtp(input, source, otp, "login");
  }

  /** Issues a recovery challenge with an opaque browser nonce bound by the F12 key. */
  requestRecoveryOtp(input: string, source: string, otp: GuardedRecoveryDependencies) {
    return this.requestOtp(input, source, otp, "recovery", otp);
  }

  /** Issues an opaque browser-bound challenge for public registration or activation. */
  requestProvisioningOtp(
    purpose: ProvisioningPurpose,
    input: string,
    source: string,
    otp: GuardedRecoveryDependencies,
  ) {
    return this.requestOtp(input, source, otp, purpose, otp);
  }

  /** Performs the shared guarded challenge issue and delivers only after commit. */
  private async requestOtp(
    input: string,
    source: string,
    otp: GuardedOtpDependencies,
    purpose: "login" | "recovery" | ProvisioningPurpose,
    recovery?: GuardedRecoveryDependencies,
  ) {
    const parsed = authenticationMobileSchema.safeParse(input);
    if (!parsed.success) return invalid;
    const mobile = parsed.data;
    const { secrets, writer } = this.dependencies;
    const keyId = keyIdSchema.parse(otp.activeKeyId);
    const key = otp.keys.get(keyId);
    if (!key) throw new Error("Active guarded OTP key is unavailable.");
    const reference = secrets.opaqueToken();
    const nonce = recovery ? secrets.opaqueToken() : null;
    const bindingKey = recovery?.bindingKeys.get(recovery.bindingVersion);
    if (recovery && !bindingKey) throw new Error("Active browser binding key is unavailable.");
    const browser =
      !recovery || !nonce || !bindingKey || purpose === "login"
        ? null
        : purpose === "recovery"
          ? digestRecoveryBrowserBinding(
              { challengeReference: reference, nonce, keyVersion: recovery.bindingVersion },
              recovery.bindingKeys,
            )
          : provisioningBinding(purpose, reference, nonce, bindingKey);
    const code = secrets.otp(authenticationPolicy.otpDigits);
    const verifier = Buffer.from(key.otpDigest([purpose, reference, mobile, code]), "hex");
    const sourceDigest = Buffer.from(
      authenticationRateKey(secrets, "otp-issue-source", source),
      "hex",
    );
    const mobileDigest = Buffer.from(
      authenticationRateKey(secrets, "otp-issue-mobile", mobile),
      "hex",
    );
    const result = await writer.$transaction(async (transaction) => {
      const request = await this.envelope(
        transaction,
        12,
        { sourceDigest, mobile },
        { purpose, sourceDigest, mobile, mobileDigest, reference, keyId, verifier, browser },
      );
      return otpRow(
        otpIssue,
        await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${request.requestId});
        DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${request.issuedAtUtc}, 126);
        DECLARE @browser varbinary(32) = CONVERT(varbinary(32), ${browser});
        EXEC guarded.IssueChallenge @request_id, @issued_at, ${request.bindingDigest}, ${request.requestDigest},
          ${request.keyVersion}, ${mobile}, ${purpose}, ${sourceDigest}, ${mobileDigest}, ${reference}, ${keyId}, ${verifier}, @browser;
      `,
      );
    }, serializable);
    if (result.outcome !== 1) {
      return result.reason === "RATE_LIMITED"
        ? ({ ok: false, code: "RATE_LIMITED" } as const)
        : unavailable;
    }
    if (result.challenge_reference !== reference)
      throw new Error("Unexpected guarded OTP challenge binding.");
    const expiresAt = result.expires_at.getTime();
    if (result.deliver)
      await otp.delivery.send({ id: reference, mobile, purpose, code, expiresAt });
    return {
      ok: true,
      id: recovery ? [reference, nonce, recovery.bindingVersion].join(".") : reference,
      expiresAt,
      resendSeconds: authenticationPolicy.resendMs / 1000,
    } as const;
  }

  /** Verifies an OTP and issues the bound SQL session through one guarded transaction. */
  async loginWithOtp(
    input: OtpLoginInput,
    context: AuthenticationContext,
    otp: GuardedOtpDependencies,
  ): Promise<SessionOutcome> {
    const parsed = otpLoginSchema.safeParse(input);
    if (!parsed.success) return invalid;
    const { mobile, otp: code } = parsed.data;
    const { secrets, writer } = this.dependencies;
    const reference = isOpaqueAuthenticationToken(context.challengeId)
      ? context.challengeId
      : secrets.opaqueToken();
    const session = secrets.opaqueToken();
    const refresh = secrets.opaqueToken();
    const candidate = Buffer.from(secrets.tokenHash(refresh), "hex");
    const sourceDigest = Buffer.from(
      authenticationRateKey(secrets, "otp-verify-source", context.source),
      "hex",
    );
    const result = await writer.$transaction(async (transaction) => {
      const request = await this.envelope(
        transaction,
        14,
        { mobile, reference, sourceDigest },
        { purpose: "login", mobile, reference, code, sourceDigest, session, candidate },
      );
      const row = otpRow(
        otpVerifier,
        await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${request.requestId});
        EXEC guarded.ReadChallengeVerifier ${reference}, ${mobile}, N'login', @request_id;
      `,
      );
      const challenge = row.outcome === 1 ? row.challenge_id : null;
      const key = row.outcome === 1 ? otp.keys.get(row.key_id) : undefined;
      const verified =
        row.outcome === 1 &&
        key !== undefined &&
        key.matchesDigest(
          key.otpDigest(["login", reference, mobile, code]),
          Buffer.from(row.verifier).toString("hex"),
        );
      return otpRow(
        otpSession,
        await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${request.requestId});
        DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${request.issuedAtUtc}, 126);
        EXEC guarded.VerifyChallenge @request_id, @issued_at, ${request.bindingDigest}, ${request.requestDigest},
          ${request.keyVersion}, ${reference}, ${mobile}, N'login', ${sourceDigest}, ${challenge},
          ${verified}, ${candidate}, ${session};
      `,
      );
    }, serializable);
    if (result.outcome !== 1) {
      return result.reason === "RATE_LIMITED" ? { ok: false, code: "RATE_LIMITED" } : invalid;
    }
    if (result.session_reference !== session)
      throw new Error("Unexpected guarded OTP session binding.");
    return this.issue(result.resource_id, result.session_reference, result.expires_at, refresh);
  }

  /** Verifies a browser-bound recovery OTP before returning its opaque grant. */
  async verifyRecovery(
    input: OtpLoginInput,
    context: AuthenticationContext,
    otp: GuardedRecoveryDependencies,
  ) {
    return this.verifyBoundOtp("recovery", input, context, otp);
  }

  /** Verifies the submitted code against the original browser challenge. */
  verifyProvisioningOtp(
    purpose: ProvisioningPurpose,
    input: unknown,
    context: AuthenticationContext,
    otp: GuardedRecoveryDependencies,
  ) {
    return this.verifyBoundOtp(purpose, input, context, otp);
  }

  /** Verifies and consumes a guarded challenge and returns its purpose-bound proof. */
  private async verifyBoundOtp(
    purpose: "recovery" | ProvisioningPurpose,
    input: unknown,
    context: AuthenticationContext,
    otp: GuardedRecoveryDependencies,
  ) {
    const body = otpLoginSchema.safeParse(input);
    const browserContext = browserCookie.safeParse(context.challengeId?.split("."));
    if (!body.success || !browserContext.success) return invalid;
    const { mobile, otp: code } = body.data;
    const [reference, nonce, version] = browserContext.data;
    const browserVersion = Number(version);
    const bindingKey = otp.bindingKeys.get(browserVersion);
    if (!bindingKey) return invalid;
    const browser =
      purpose === "recovery"
        ? digestRecoveryBrowserBinding(
            { challengeReference: reference, nonce, keyVersion: browserVersion },
            otp.bindingKeys,
          )
        : provisioningBinding(purpose, reference, nonce, bindingKey);
    const { secrets, writer } = this.dependencies;
    const token = secrets.opaqueToken();
    const candidate = Buffer.from(secrets.tokenHash(token), "hex");
    const sourceDigest = Buffer.from(
      authenticationRateKey(secrets, "otp-verify-source", context.source),
      "hex",
    );
    const result = await writer.$transaction(async (transaction) => {
      const request = await this.envelope(
        transaction,
        14,
        { mobile, reference, sourceDigest, browser, browserVersion },
        {
          purpose,
          mobile,
          reference,
          code,
          sourceDigest,
          browser,
          browserVersion,
          candidate,
        },
      );
      const row = otpRow(
        otpVerifier,
        await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${request.requestId});
        EXEC guarded.ReadChallengeVerifier ${reference}, ${mobile}, ${purpose}, @request_id, ${browser};
      `,
      );
      const challenge = row.outcome === 1 ? row.challenge_id : null;
      const key = row.outcome === 1 ? otp.keys.get(row.key_id) : undefined;
      const verified =
        row.outcome === 1 &&
        key !== undefined &&
        key.matchesDigest(
          key.otpDigest([purpose, reference, mobile, code]),
          Buffer.from(row.verifier).toString("hex"),
        );
      const verifiedProof = otpRow(
        otpRecovery,
        await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${request.requestId});
        DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${request.issuedAtUtc}, 126);
        EXEC guarded.VerifyChallenge @request_id, @issued_at, ${request.bindingDigest}, ${request.requestDigest},
          ${request.keyVersion}, ${reference}, ${mobile}, ${purpose}, ${sourceDigest}, ${challenge},
          ${verified}, ${candidate}, @session = NULL, @browser = ${browser}, @browser_version = ${browserVersion};
      `,
      );
      return {
        result: verifiedProof,
        target: row.outcome === 1 ? row.user_id : null,
        revision: row.outcome === 1 ? row.invitation_revision : null,
      };
    }, serializable);
    if (result.result.outcome !== 1) {
      return result.result.reason === "RATE_LIMITED"
        ? ({ ok: false, code: "RATE_LIMITED" } as const)
        : invalid;
    }
    if (
      purpose === "activation" &&
      (!result.target || !result.revision || result.result.resource_id !== result.target)
    ) {
      throw new Error("Missing guarded invitation binding.");
    }
    const claim = Buffer.from(
      JSON.stringify({ token, target: result.target, revision: result.revision, mobile }),
    ).toString("base64url");
    const proof =
      purpose === "recovery"
        ? [reference, nonce, version, token].join(".")
        : claim + "." + signProvisioningClaim(browser, claim, bindingKey).toString("base64url");
    return { ok: true, token: proof, expiresAt: result.result.expires_at.getTime() } as const;
  }

  /** Completes verified registration or first activation using the existing guarded procedure. */
  async completeProvisioning(
    purpose: ProvisioningPurpose,
    input: unknown,
    context: { challengeId?: string; token?: string },
    otp: GuardedRecoveryDependencies,
  ) {
    const registration =
      purpose === "registration" ? registrationSchema.safeParse(input) : undefined;
    const recipient = registration ?? activationSchema.safeParse(input);
    if (!recipient.success) throw new AuthorizationError("INVALID_INPUT");
    const email = registration?.success ? registration.data.email : undefined;
    if (email !== undefined && !accountExtensionsEnabled())
      throw new AuthorizationError("UNAVAILABLE");
    const browserContext = browserCookie.safeParse(context.challengeId?.split("."));
    const [claim, signature, trailing] = context.token?.split(".") ?? [];
    if (
      !browserContext.success ||
      !claim ||
      claim.length > 512 ||
      trailing !== undefined ||
      !signature ||
      !/^[\w-]{43}$/.test(signature)
    )
      throw new AuthorizationError("UNAUTHENTICATED");
    const [reference, nonce, version] = browserContext.data;
    const bindingKey = otp.bindingKeys.get(Number(version));
    if (!bindingKey) throw new AuthorizationError("UNAUTHENTICATED");
    const browser = provisioningBinding(purpose, reference, nonce, bindingKey);
    if (
      !timingSafeEqual(
        Buffer.from(signature, "base64url"),
        signProvisioningClaim(browser, claim, bindingKey),
      )
    ) {
      throw new AuthorizationError("UNAUTHENTICATED");
    }
    const proof = proofCookie.parse(JSON.parse(Buffer.from(claim, "base64url").toString("utf8")));
    if (
      proof.mobile !== recipient.data.mobile ||
      (purpose === "activation" && (!proof.target || !proof.revision))
    )
      throw new AuthorizationError("UNAUTHENTICATED");
    const { secrets, writer } = this.dependencies;
    const tokenDigest = Buffer.from(secrets.tokenHash(proof.token), "hex");
    const passwordHash = await secrets.hashPassword(recipient.data.password);
    return writer.$transaction(async (transaction) => {
      const authority = {
        reference,
        browser,
        tokenDigest,
        target: proof.target,
        revision: proof.revision,
      };
      const request = await this.envelope(
        transaction,
        purpose === "registration" ? 3 : 4,
        authority,
        {
          ...authority,
          purpose,
          mobile: proof.mobile,
          passwordHash,
          name: registration?.success ? registration.data.name : null,
          ...(email === undefined ? {} : { email }),
        },
      );
      const rows = registration?.success
        ? await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${request.requestId});
        DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${request.issuedAtUtc}, 126);
        EXEC guarded.RegisterCustomer @request_id,@issued_at,${request.bindingDigest},${request.requestDigest},${request.keyVersion},
          ${registration.data.name},${proof.mobile},${reference},${tokenDigest},${browser},${passwordHash}${email === undefined ? Prisma.empty : Prisma.sql`,${email}`};
      `
        : await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${request.requestId});
        DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${request.issuedAtUtc}, 126);
        EXEC guarded.ActivateInvitation @request_id,@issued_at,${request.bindingDigest},${request.requestDigest},${request.keyVersion},
          ${proof.target},${proof.revision},${reference},${tokenDigest},${browser},${passwordHash};
      `;
      const row = otpRow(provisioningResult, rows);
      if (row.outcome !== 1)
        throw new AuthorizationError(
          row.reason === "CONFLICT"
            ? "CONFLICT"
            : row.reason === "INVALID_INPUT"
              ? "INVALID_INPUT"
              : "UNAUTHENTICATED",
        );
      return { id: row.resource_id };
    }, serializable);
  }

  /** Consumes browser-bound recovery proof and replaces a credential in one guarded transaction. */
  async resetPassword(
    cookie: string | undefined,
    input: unknown,
    otp: GuardedRecoveryDependencies,
  ) {
    const body = resetPasswordSchema.safeParse(input);
    const parts = cookie?.split(".") ?? [];
    const browserContext = browserCookie.safeParse(parts.slice(0, 3));
    const token = parts[3];
    if (
      !body.success ||
      !browserContext.success ||
      parts.length !== 4 ||
      !isOpaqueAuthenticationToken(token)
    )
      return invalid;
    const [reference, nonce, version] = browserContext.data;
    const browserVersion = Number(version);
    if (!otp.bindingKeys.has(browserVersion)) return invalid;
    const browser = digestRecoveryBrowserBinding(
      { challengeReference: reference, nonce, keyVersion: browserVersion },
      otp.bindingKeys,
    );
    const { secrets, writer } = this.dependencies;
    const tokenDigest = Buffer.from(secrets.tokenHash(token), "hex");
    const passwordHash = await secrets.hashPassword(body.data.password);
    const result = await writer.$transaction(async (transaction) => {
      const requestId = randomUUID();
      const current = otpRow(
        recoveryRead,
        await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${requestId});
        EXEC guarded.ReadChallengeVerifier ${reference}, NULL, N'recovery', @request_id, ${browser}, ${tokenDigest}, ${browserVersion};
      `,
      );
      if (current.outcome !== 1) return current;
      const mobileKey = Buffer.from(
        authenticationRateKey(secrets, "password-mobile", current.mobile),
        "hex",
      );
      const request = await this.envelope(
        transaction,
        15,
        { reference, browser, browserVersion, tokenDigest },
        {
          reference,
          browser,
          browserVersion,
          tokenDigest,
          credentialVersion: current.resource_version,
          passwordHash,
          mobileKey,
        },
        requestId,
      );
      return otpRow(
        recoveryWrite,
        await transaction.$queryRaw`
        DECLARE @request_id uniqueidentifier = CONVERT(uniqueidentifier, ${request.requestId});
        DECLARE @issued_at datetime2(7) = CONVERT(datetime2(7), ${request.issuedAtUtc}, 126);
        EXEC guarded.ReplaceRecoveredCredential @request_id, @issued_at, ${request.bindingDigest}, ${request.requestDigest},
          ${request.keyVersion}, ${tokenDigest}, ${reference}, ${browser}, ${browserVersion}, ${current.resource_version},
          ${passwordHash}, ${mobileKey};
      `,
      );
    }, serializable);
    return result.outcome === 1 ? ({ ok: true, accountId: result.resource_id } as const) : invalid;
  }

  /** Verifies signed session claims and commits the guarded change before acknowledging success. */
  async changeOwnPassword(
    access: string | undefined,
    input: unknown,
    context: AuthenticationContext,
  ): Promise<OwnPasswordChangeResult> {
    const body = changeOwnPasswordSchema.safeParse(input);
    if (!body.success) return { ok: false, code: "INVALID_INPUT" };
    const claims = await this.verify(access);
    if (!claims || claims.exp * 1000 <= Date.now()) return { ok: false, code: "UNAUTHENTICATED" };
    const { writer, secrets } = this.dependencies;
    const actor = Number(claims.sub);
    const session = claims.sid;
    const tokenExpiresAt = new Date(claims.exp * 1000);
    const sourceKey = Buffer.from(
      authenticationRateKey(secrets, "password-change-source", context.source),
      "hex",
    );
    const accountKey = Buffer.from(
      authenticationRateKey(secrets, "password-change-account", String(actor)),
      "hex",
    );
    return writer.$transaction(async (transaction) => {
      const { currentPassword, newPassword } = body.data;
      const request = await this.envelope(
        transaction,
        27,
        { actor, session },
        {
          actor,
          session,
          sourceKey,
          accountKey,
          expiresAt: tokenExpiresAt.toISOString(),
          currentPassword,
          newPassword,
        },
      );
      return guardedOwnPasswordChange(transaction, secrets, {
        ...request,
        actor,
        session,
        tokenExpiresAt,
        sourceKey,
        accountKey,
        currentPassword,
        newPassword,
      });
    }, serializable);
  }

  /** Rotates a presented refresh token. Replay and eligibility failures commit their security effects. */
  async rotate(refresh?: string): Promise<SessionOutcome> {
    const { secrets, writer } = this.dependencies;
    const successor = secrets.opaqueToken();
    // Unknown proof is represented by a fresh random digest so the procedure
    // can report the same denial and redacted audit as other invalid tokens.
    const presentedDigest = Buffer.from(
      secrets.tokenHash(isOpaqueAuthenticationToken(refresh) ? refresh : secrets.opaqueToken()),
      "hex",
    );
    const successorDigest = Buffer.from(secrets.tokenHash(successor), "hex");
    const result = await writer.$transaction(async (transaction) => {
      const request = await this.envelope(
        transaction,
        16,
        { presentedDigest },
        { presentedDigest, successorDigest },
      );
      return rotateGuardedRefresh(transaction, { ...request, presentedDigest, successorDigest });
    }, serializable);
    if ("session_reference" in result)
      return this.issue(result.resource_id, result.session_reference, result.expires_at, successor);
    return "reconciled" in result && result.outcome === 1 ? unavailable : invalid;
  }

  /** Resolves verified access claims against an eligible, persisted SQL session and current account. */
  async resolve(access?: string): Promise<AuthenticatedIdentity | null> {
    const claims = await this.verify(access);
    if (!claims) return null;
    const accountId = Number(claims.sub);
    const { writer, findAccount } = this.dependencies;
    const session = await writer.$transaction(
      (transaction) =>
        resolveGuardedSession(transaction, { accountId, sessionReference: claims.sid }),
      serializable,
    );
    if (!session) return null;
    const user = await findAccount(accountId);
    if (
      !user ||
      !user.isActive ||
      user.accountType !== session.accountType ||
      Date.now() >= Math.min(session.expiresAt, claims.exp * 1000)
    )
      return null;
    return { source: "session", user };
  }

  /** Supplies a verified persisted staff session binding for guarded administration. */
  async administrativeBinding(access?: string) {
    const claims = await this.verify(access);
    if (!claims) return null;
    const identity = await this.resolve(access);
    if (!identity || identity.user.accountType !== "STAFF") return null;
    return { accountId: identity.user.id, sessionReference: claims.sid };
  }

  /** Revokes the caller's bound refresh or access session without requiring both. */
  async revoke(
    access?: string,
    refresh?: string,
    kind: "session.logout" | "session.revoke" = "session.logout",
  ) {
    const { writer, secrets } = this.dependencies;
    const claims = await this.verify(access);
    const session = claims
      ? { accountId: Number(claims.sub), sessionReference: claims.sid }
      : undefined;
    const refreshDigest = isOpaqueAuthenticationToken(refresh)
      ? Buffer.from(secrets.tokenHash(refresh), "hex")
      : undefined;
    // Keep an invalid-proof attempt uniform and auditable without supplying an actor.
    const proof =
      refreshDigest ??
      (session ? undefined : Buffer.from(secrets.tokenHash(secrets.opaqueToken()), "hex"));
    const action: "logout" | "revoke" = kind === "session.logout" ? "logout" : "revoke";
    await writer.$transaction(async (transaction) => {
      const authority = {
        accountId: session?.accountId ?? null,
        sessionReference: session?.sessionReference ?? null,
        refreshDigest: proof ?? null,
      };
      const request = await this.envelope(transaction, 17, authority, { ...authority, action });
      const revocation = proof
        ? { ...request, action, refreshDigest: proof, session }
        : session
          ? { ...request, action, session }
          : undefined;
      if (!revocation) throw new Error("Missing guarded revocation proof.");
      const result = await revokeGuardedSession(transaction, revocation);
      if (result.outcome !== 1) throw new Error("Guarded session revocation failed.");
    }, serializable);
  }

  /** Uses SQL UTC to bind a fresh request while preserving DATETIME2 precision. */
  private async envelope(
    transaction: Prisma.TransactionClient,
    procedureId: number,
    authority: GuardedCanonicalValue,
    operation: GuardedCanonicalValue,
    requestId = randomUUID(),
  ) {
    const [clock] = await transaction.$queryRaw<{ utc: string }[]>`
      SELECT CONVERT(varchar(27), SYSUTCDATETIME(), 126) AS utc;
    `;
    if (!clock) throw new Error("SQL Server returned no UTC clock row.");
    return digestGuardedRequest(
      this.dependencies.receiptKey,
      {
        requestId,
        issuedAtUtc: clock.utc,
        procedureId,
        keyVersion: this.dependencies.receiptKeyVersion,
      },
      authority,
      operation,
    );
  }

  /** Issues response tokens only for the current classified account. */
  private async issue(
    accountId: number,
    sessionId: string,
    expiresAt: Date,
    refresh: string,
  ): Promise<SessionOutcome> {
    const { findAccount, jwt } = this.dependencies;
    const user = await findAccount(accountId);
    const now = Math.floor(Date.now() / 1000) * 1000;
    const sessionExpiresAt = expiresAt.getTime();
    if (!user?.isActive || sessionExpiresAt <= now) return invalid;
    const accessToken = await jwt.signAccessToken({ sub: String(accountId), sid: sessionId });
    return {
      ok: true,
      user,
      sessionId,
      accessToken,
      refreshToken: refresh,
      sessionExpiresAt,
      accessTokenExpiresAt: Math.min(
        now + authenticationPolicy.accessSeconds * 1000,
        sessionExpiresAt,
      ),
    };
  }

  /** Treats only declared JWT verification failures as absent claims. */
  private async verify(access?: string) {
    if (!access) return undefined;
    try {
      const claims = await this.dependencies.jwt.verifyAccessToken(access);
      return /^[1-9]\d{0,9}$/.test(claims.sub) && Number(claims.sub) <= 2147483647
        ? claims
        : undefined;
    } catch (error) {
      if (error instanceof InvalidAccessTokenError) return undefined;
      throw error;
    }
  }
}
