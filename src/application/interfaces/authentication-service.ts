import type { AuthenticatedIdentity } from "@/application/dto/authentication";

/** Server authentication boundary shared by protected pages, handlers and actions. */
export interface IAuthenticationService {
  /**
   * Resolves the identity for the current request from the configured provider.
   * @returns The classified principal or null when the request has no usable identity.
   */
  getCurrentIdentity(): Promise<AuthenticatedIdentity | null>;
}
