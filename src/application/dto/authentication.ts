import type { AccountType } from "@/domain/entities/account";
/** Mobile credentials submitted to the password authentication port. */
export type PasswordLoginInput = { mobile: string; password: string };
/** Redacted outcome of an authenticated own-password change. */
export type OwnPasswordChangeResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | "INVALID_INPUT"
        | "INVALID_CREDENTIALS"
        | "UNAUTHENTICATED"
        | "RATE_LIMITED"
        | "UNAVAILABLE";
    };
/** Mobile credentials with a text code that preserves leading zeroes. */
export type OtpLoginInput = { mobile: string; otp: string };

/** Trusted request context. The adapter supplies the source and HttpOnly challenge identifier. */
export type AuthenticationContext = Readonly<{ source: string; challengeId?: string }>;

/** Request identity projected from a verified provider with current account and role codes. */
export type AuthenticatedIdentity = Readonly<{
  source: "session";
  user: Readonly<{
    id: number;
    name: string;
    mobile: string;
    accountType: AccountType;
    /** Verified customer association used for ownership checks. */
    customerId?: number;
    roles: readonly string[];
    isSuperAdmin: boolean;
    isActive: boolean;
  }>;
}>;

/** Discriminated login outcome with issued session tokens or a declared authentication failure. */
export type AuthenticationResult =
  | {
      ok: true;
      sessionId: string;
      accessToken: string;
      refreshToken: string;
      accessTokenExpiresAt: number;
      /** Absolute session expiry in epoch milliseconds, when supplied by the session provider. */
      sessionExpiresAt?: number;
    }
  | { ok: false; code: "INVALID_CREDENTIALS" | "RATE_LIMITED" | "UNAVAILABLE" };
