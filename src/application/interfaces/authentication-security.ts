import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { OtpPurpose } from "@/application/interfaces/session-repository";

/** Account lookups project only active, compatible principals through the existing classifier. */
export interface IAuthenticationAccounts {
  /** Resolves a unique eligible account from its normalized international mobile identifier. */
  byMobile(mobile: string): Promise<AuthenticatedIdentity["user"] | undefined>;
  /** Reloads the current active principal and compatible role assignments for a protected request. */
  byId(accountId: number): Promise<AuthenticatedIdentity["user"] | undefined>;
}

/** Cryptographic operations injected into authentication workflows. */
export interface IAuthenticationSecrets {
  /** Creates an encoded Argon2id password hash with a fresh salt. */
  hashPassword(password: string): Promise<string>;
  /** Verifies a password against an encoded Argon2id hash without exposing credential material. */
  verifyPassword(hash: string, password: string): Promise<boolean>;
  /** Generates a high-entropy opaque token for exchange with a client. */
  opaqueToken(): string;
  /** Derives an index key for a high-entropy token. */
  tokenHash(token: string): string;
  /** Generates a uniform decimal code of the given length, including leading zeroes. */
  otp(digits: number): string;
  /** Computes a keyed verifier bound to a purpose, challenge, mobile and code. */
  otpDigest(parts: readonly string[]): string;
  /** Compares keyed verifiers without timing differences for equal-size inputs. */
  matchesDigest(actual: string, expected: string): boolean;
}

/** Delivers a one-time code through a server-side provider selected by composition. */
export interface IOtpDelivery {
  /** Sends a private code to the intended recipient. Delivery errors reject the promise. */
  send(
    message: Readonly<{
      id: string;
      mobile: string;
      purpose: OtpPurpose;
      code: string;
      expiresAt: number;
    }>,
  ): Promise<void>;
}

/** Validated server configuration. Durations use milliseconds except the JWT lifetime. */
export type AuthenticationPolicy = Readonly<{
  accessSeconds: number;
  sessionMs: number;
  otpDigits: number;
  otpMs: number;
  resendMs: number;
  otpAttempts: number;
  passwordAttempts: number;
  throttleMs: number;
  sourcePasswordAttempts: number;
  sourceOtpRequests: number;
  sourceOtpVerifications: number;
  mobileOtpRequests: number;
  auditLimit: number;
}>;
