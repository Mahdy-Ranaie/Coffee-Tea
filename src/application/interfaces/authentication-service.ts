import type { AuthenticatedIdentity } from "@/application/dto/authentication";

export interface IAuthenticationService {
  getCurrentIdentity(): Promise<AuthenticatedIdentity | null>;
}
