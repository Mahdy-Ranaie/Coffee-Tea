import { expect, it, vi } from "vitest";
import type { ILoginService } from "@/application/interfaces/login-service";
import { otpLoginSchema, passwordLoginSchema } from "@/application/validation/authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
it("supports independent, typed password and OTP workflows with an injected service", async () => {
  const login = {
    loginWithPassword: vi
      .fn<ILoginService["loginWithPassword"]>()
      .mockResolvedValue({ ok: false, code: "INVALID_CREDENTIALS" }),
    loginWithOtp: vi
      .fn<ILoginService["loginWithOtp"]>()
      .mockResolvedValue({ ok: false, code: "RATE_LIMITED" }),
  } satisfies ILoginService;

  const password = passwordLoginSchema.parse({ mobile: " +989120000000 ", password: " spaced " });
  const otp = otpLoginSchema.parse({ mobile: "+989120000000", otp: "001234" });

  await expect(login.loginWithPassword(password)).resolves.toEqual({
    ok: false,
    code: "INVALID_CREDENTIALS",
  });
  await expect(login.loginWithOtp(otp)).resolves.toEqual({ ok: false, code: "RATE_LIMITED" });
  expect(login.loginWithPassword).toHaveBeenCalledExactlyOnceWith({
    mobile: "+989120000000",
    password: " spaced ",
  });
  expect(login.loginWithOtp).toHaveBeenCalledExactlyOnceWith({
    mobile: "+989120000000",
    otp: "001234",
  });
});

it("rejects malformed login inputs and extra fields", () => {
  expect(passwordLoginSchema.safeParse({ mobile: "09120000000", password: "x" }).success).toBe(
    false,
  );
  expect(passwordLoginSchema.safeParse({ mobile: "+989120000000", password: "" }).success).toBe(
    false,
  );
  expect(
    passwordLoginSchema.safeParse({ mobile: "+989120000000", password: "a".repeat(257) }).success,
  ).toBe(false);
  expect(otpLoginSchema.safeParse({ mobile: "+989120000000", otp: 123456 }).success).toBe(false);
  expect(
    otpLoginSchema.safeParse({ mobile: "+989120000000", otp: "123456", role: "Admin" }).success,
  ).toBe(false);
});
