import type {
  AuthenticationResult,
  OtpLoginInput,
  PasswordLoginInput,
} from "@/application/dto/authentication";

/** Port for the deferred credential-to-session workflows. */
export interface ILoginService {
  /** Exchanges mobile and password credentials for a session result. */
  loginWithPassword(input: PasswordLoginInput): Promise<AuthenticationResult>;
  /** Exchanges a mobile number and one-time code for a session result. */
  loginWithOtp(input: OtpLoginInput): Promise<AuthenticationResult>;
}
