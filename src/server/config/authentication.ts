import "server-only";

import { z } from "zod";
import type { AuthenticationPolicy } from "@/application/interfaces/authentication-security";
import { authenticationInputLimits } from "@/application/validation/authentication";

const minute = 60_000;
const positive = z.number().int().positive();
const durationPolicy = z
  .object({
    accessSeconds: positive.max(900),
    sessionMs: positive.max(24 * 60 * minute),
    otpDigits: z.literal(authenticationInputLimits.otpDigits),
    otpMs: positive,
    resendMs: positive,
    otpAttempts: positive,
    passwordAttempts: positive,
    throttleMs: positive,
    sourcePasswordAttempts: positive,
    sourceOtpRequests: positive,
    sourceOtpVerifications: positive,
    mobileOtpRequests: positive,
    auditLimit: positive,
  })
  .refine((policy) => policy.resendMs < policy.otpMs && policy.otpMs < policy.sessionMs);

/** Owner-approved durations and attempt limits with conservative loopback source limits. */
export const authenticationPolicy: AuthenticationPolicy = Object.freeze(
  durationPolicy.parse({
    accessSeconds: 15 * 60,
    sessionMs: 24 * 60 * minute,
    otpDigits: authenticationInputLimits.otpDigits,
    otpMs: 5 * minute,
    resendMs: minute,
    otpAttempts: 5,
    passwordAttempts: 5,
    throttleMs: 15 * minute,
    sourcePasswordAttempts: 60,
    sourceOtpRequests: 30,
    sourceOtpVerifications: 120,
    mobileOtpRequests: 5,
    auditLimit: 1000,
  }),
);

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Checks whether the local provider is enabled before accessing request-specific data. */
export function developmentAuthenticationEnabled() {
  return process.env.NODE_ENV === "development" && process.env.DEV_AUTH_ENABLED === "true";
}

/** Requires explicitly enabled development and a loopback host for temporary identity providers. */
export function allowsDevelopmentAuthentication(host: string | null) {
  return (
    developmentAuthenticationEnabled() &&
    host !== null &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host)
  );
}

/** Keeps own-password change disabled until the guarded package and cutover are separately approved. */
export function ownPasswordChangeEnabled() {
  return process.env.PRODUCT_FLOW_OWN_PASSWORD_CHANGE_ENABLED === "true";
}

/** Validates the optional local mailbox name. The directory always lives under ignored runtime data. */
export const localMailboxName = z
  .string()
  .regex(/^[A-Za-z0-9-]{1,64}$/)
  .default("local");
