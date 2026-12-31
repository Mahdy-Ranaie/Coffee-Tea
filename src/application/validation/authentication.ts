import { z } from "zod";
import { asciiDigits } from "@/lib/decimal-text";

/** Input constraints shared by server policy and browser forms. Password text is preserved exactly. */
export const authenticationInputLimits = {
  passwordMin: 12,
  passwordMax: 256,
  otpDigits: 6,
} as const;

/** Normalizes localized digits and existing Iranian national fixture mobiles to E.164. */
export function normalizeAuthenticationMobile(value: string) {
  const normalized = asciiDigits(value.trim()).replace(/[ ()-]/g, "");
  return /^09[0-9]{9}$/.test(normalized) ? "+98" + normalized.slice(1) : normalized;
}

export const authenticationMobileSchema = z
  .string()
  .max(40)
  .transform(normalizeAuthenticationMobile)
  .pipe(z.string().regex(/^\+[1-9][0-9]{1,14}$/, "mobile_format"));

export const passwordLoginSchema = z.strictObject({
  mobile: authenticationMobileSchema,
  password: z
    .string()
    .min(1, "password_required")
    .max(authenticationInputLimits.passwordMax, "password_max"),
});

export const otpLoginSchema = z.strictObject({
  mobile: authenticationMobileSchema,
  otp: z
    .string()
    .max(authenticationInputLimits.otpDigits)
    .transform(asciiDigits)
    .pipe(
      z.string().regex(new RegExp(`^[0-9]{${authenticationInputLimits.otpDigits}}$`), "otp_format"),
    ),
});

export const otpRequestSchema = z.strictObject({ mobile: authenticationMobileSchema });

export const resetPasswordSchema = z.strictObject({
  password: z
    .string()
    .max(authenticationInputLimits.passwordMax)
    .refine((password) => Array.from(password).length >= authenticationInputLimits.passwordMin),
});

/** Validates exact password text for an authenticated change, including independent confirmation. */
export const changeOwnPasswordSchema = z
  .strictObject({
    currentPassword: passwordLoginSchema.shape.password,
    newPassword: resetPasswordSchema.shape.password,
    confirmPassword: passwordLoginSchema.shape.password,
  })
  .superRefine(({ currentPassword, newPassword, confirmPassword }, ctx) => {
    if (newPassword !== confirmPassword)
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "password_confirmation" });
    if (newPassword === currentPassword)
      ctx.addIssue({ code: "custom", path: ["newPassword"], message: "password_unchanged" });
  });
