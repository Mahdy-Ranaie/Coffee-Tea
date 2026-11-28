export type PasswordLoginInput = { mobile: string; password: string };
export type OtpLoginInput = { mobile: string; otp: string };

export type AuthenticatedIdentity = Readonly<{
  source: "development" | "session";
  user: Readonly<{
    id: number;
    name: string;
    mobile: string;
    roles: readonly string[];
    isSuperAdmin: boolean;
    isActive: boolean;
  }>;
}>;

export type AuthenticationResult =
  | {
      ok: true;
      sessionId: string;
      accessToken: string;
      refreshToken: string;
      accessTokenExpiresAt: number;
    }
  | { ok: false; code: "INVALID_CREDENTIALS" | "RATE_LIMITED" | "UNAVAILABLE" };
