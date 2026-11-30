import { randomUUID } from "node:crypto";
import { expect, test } from "./qa-test";
import { type Response } from "@playwright/test";
import { developmentAccount, developmentURL } from "./development-identity";
import { readDevelopmentOtp } from "./development-otp";

/** Reads the server's absolute cookie deadline independently of browser clock-skew adjustment. */
async function refreshDeadline(response: Response) {
  const line = (await response.headersArray()).find(
    ({ name, value }) => name.toLowerCase() === "set-cookie" && value.startsWith("pf-refresh="),
  );
  const deadline = /expires=([^;]+)/i.exec(line?.value ?? "")?.[1];
  if (!deadline) throw new Error("Refresh cookie deadline is missing.");
  return deadline;
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("recovers credentials, signs in, renews the authorized session and logs out", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const base = developmentURL;
  const { mobile } = await developmentAccount("Seller C");
  const password = "test-only-" + randomUUID();
  await page.context().addCookies([{ name: "pf-locale", value: "en", url: base }]);
  await page.goto(base + "/auth/login");
  await page.getByRole("button", { name: "Recover access", exact: true }).click();
  await page.getByRole("textbox", { name: "Mobile number" }).fill(mobile);
  await page.getByRole("button", { name: "Request code" }).click();
  await expect(page.getByRole("status")).toContainText("If the account is eligible");
  await expect(page.getByRole("button", { name: /Resend available/ })).toBeDisabled();
  await page
    .getByRole("textbox", { name: "Six-digit code" })
    .fill(await readDevelopmentOtp(page, "recovery"));
  await page.getByRole("button", { name: "Verify code" }).click();
  await page.getByLabel("New password").fill(password);
  await page.getByRole("button", { name: "Replace password", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Replace password" }).click();
  await expect(page.getByRole("status")).toContainText("Password replaced");
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Mobile number" }).fill(mobile);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const loginResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/auth/password"),
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(base + "/staff/dashboard");
  const originalDeadline = await refreshDeadline(await loginResponse);
  const cookies = await page.context().cookies();
  const first = cookies.find((cookie) => cookie.name === "pf-refresh");
  expect(first).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/" });
  expect(cookies.find((cookie) => cookie.name === "pf-access")).toMatchObject({
    httpOnly: true,
    sameSite: "Strict",
  });
  expect(await page.evaluate(() => document.cookie)).not.toContain("pf-refresh");
  expect((await page.request.get(base + "/api/v1/staff/orders")).ok()).toBe(true);

  await page.context().clearCookies({ name: "pf-access" });
  const refreshResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/v1/auth/refresh"),
  );
  await page.goto(base + "/staff/dashboard");
  await expect(page).toHaveURL(base + "/staff/dashboard");
  const newCookie = (await page.context().cookies()).find((cookie) => cookie.name === "pf-refresh");
  expect(newCookie?.value).not.toBe(first?.value);
  expect(await refreshDeadline(await refreshResponse)).toBe(originalDeadline);

  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  expect((await page.request.get(base + "/api/v1/staff/orders")).ok()).toBe(true);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(base + "/auth/login");
  expect(
    (await page.context().cookies()).some((cookie) => /^pf-(access|refresh)$/.test(cookie.name)),
  ).toBe(false);
  expect((await page.request.get(base + "/api/v1/staff/orders")).status()).toBe(401);
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("localizes OTP sign-in and preserves customer ownership and staff boundaries", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const base = developmentURL;
  await page.context().addCookies([{ name: "pf-locale", value: "fa", url: base }]);
  await page.goto(base + "/auth/login");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("button", { name: "رمز یک‌بارمصرف", exact: true })).toBeVisible();
  await page.context().addCookies([{ name: "pf-locale", value: "ar", url: base }]);
  await page.reload();
  await expect(page.getByRole("button", { name: "رمز لمرة واحدة", exact: true })).toBeVisible();
  await page.context().addCookies([{ name: "pf-locale", value: "en", url: base }]);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("button", { name: "One-time code" }).click();
  await page
    .getByRole("textbox", { name: "Mobile number" })
    .fill((await developmentAccount("Customer A")).mobile);
  await page.getByRole("button", { name: "Request code" }).click();
  await expect(page.getByRole("status")).toContainText("If the account is eligible");
  await page
    .getByRole("textbox", { name: "Six-digit code" })
    .fill(await readDevelopmentOtp(page, "login"));
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page).toHaveURL(base + "/customer/dashboard");
  await expect(page.getByText("C-1001")).toBeVisible();
  await expect(page.getByText("C-1002")).toHaveCount(0);
  expect((await page.request.get(base + "/api/v1/staff/orders")).status()).toBe(401);
});

// TODO: Fake Data - Replace with real authentication and SQL Server.
test("rejects unsafe authentication origins and keeps credential endpoints off in production", async ({
  request,
}) => {
  const invalid = await request.post(developmentURL + "/api/v1/auth/otp-request", {
    headers: { Origin: "https://foreign.invalid" },
    data: { mobile: "09000000000" },
  });
  expect(invalid.status()).toBe(403);
  expect(invalid.headers()["set-cookie"]).toBeUndefined();
  expect((await request.post(developmentURL + "/api/v1/auth/logout")).status()).toBe(403);
  const production = await request.post("/api/v1/auth/otp-request", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: { mobile: "09000000000" },
  });
  expect(production.status()).toBe(404);
  expect(production.headers()["set-cookie"]).toBeUndefined();
  const { mobile, password } = await developmentAccount("Admin");
  const productionPassword = await request.post("/api/v1/auth/password", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: { mobile, password },
  });
  expect(productionPassword.status()).toBe(404);
  expect(productionPassword.headers()["set-cookie"]).toBeUndefined();
  const oversize = await request.post(developmentURL + "/api/v1/auth/password", {
    headers: { Origin: developmentURL },
    data: { mobile: "09000000000", password: "x".repeat(4096) },
  });
  expect(oversize.status()).toBe(400);
});
