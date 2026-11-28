import { z } from "zod";

const mobile = z
  .string()
  .trim()
  .regex(/^\+[1-9][0-9]{1,14}$/, "mobile_format");

export const passwordLoginSchema = z.strictObject({
  mobile,
  password: z.string().min(1, "password_required").max(256, "password_max"),
});

export const otpLoginSchema = z.strictObject({
  mobile,
  otp: z.string().regex(/^[0-9]{4,10}$/, "otp_format"),
});
