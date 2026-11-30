import type { AuthorizationAction } from "@/application/services/authorization-actions";

/** Staff settings routes and the actions required to open them. */
export const authorizationSections = {
  roles: "role.list",
  permissions: "permission.list",
  assignments: "assignment.list",
  actions: "action.list",
  audit: "audit.list",
  accounts: "account.list",
} as const satisfies Record<string, AuthorizationAction>;

/** Implemented authorization administration subpage. */
export type AuthorizationSection = keyof typeof authorizationSections;

/** Recognizes an implemented settings route without accepting inherited keys. */
export function isAuthorizationSection(section: string): section is AuthorizationSection {
  return Object.hasOwn(authorizationSections, section);
}

/** Provides only settings links authorized by the current server decision. */
export function authorizedSettings(actions: ReadonlySet<AuthorizationAction>) {
  return Object.keys(authorizationSections).filter(
    (section): section is AuthorizationSection =>
      isAuthorizationSection(section) && actions.has(authorizationSections[section]),
  );
}
