import type {
  AuthenticationContext,
  AuthenticationResult,
  OtpLoginInput,
  PasswordLoginInput,
} from "@/application/dto/authentication";

/** Port for credential-to-session workflows. Tokens returned here remain server-side. */
export interface ILoginService {
  /** Exchanges mobile and password credentials for a session result. */
  loginWithPassword(
    input: PasswordLoginInput,
    context?: AuthenticationContext,
  ): Promise<AuthenticationResult>;
  /** Exchanges a mobile and code bound to a trusted challenge for a session result. */
  loginWithOtp(
    input: OtpLoginInput,
    context?: AuthenticationContext,
  ): Promise<AuthenticationResult>;
}
