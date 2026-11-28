import type {
  AuthenticationResult,
  OtpLoginInput,
  PasswordLoginInput,
} from "@/application/dto/authentication";

export interface ILoginService {
  loginWithPassword(input: PasswordLoginInput): Promise<AuthenticationResult>;
  loginWithOtp(input: OtpLoginInput): Promise<AuthenticationResult>;
}
