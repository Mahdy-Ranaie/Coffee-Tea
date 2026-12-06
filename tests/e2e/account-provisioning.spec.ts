import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "./qa-test";
import { type Page } from "@playwright/test";
import { developmentURL, signInWithFixture } from "./development-identity";
import { readDevelopmentOtp } from "./development-otp";

const authorizationApi = developmentURL + "/api/v1/staff/authorization/";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
const mobile = () => "0915" + String(randomInt(1_000_000, 9_999_999));
const credential = () => "test-only-" + randomUUID();

/** Performs the localized public proof step using the isolated test mailbox. */
async function verify(page: Page, number: string, purpose: "registration" | "activation") {
  await page.getByLabel("Mobile number").fill(number);
  await page.getByRole("button", { name: "Request code" }).click();
  await expect(page.getByRole("status")).toContainText("If the account is eligible");
  await expect(page.getByRole("button", { name: /Resend available/ })).toBeDisabled();
  await page.getByLabel("Six-digit code").fill(await readDevelopmentOtp(page, purpose));
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByRole("status")).toContainText("Mobile verified");
}

/** Confirms the current form using the same shared dialog as other protected changes. */
async function confirm(page: Page) {
  await page.getByRole("alertdialog").getByRole("button", { name: "Apply change" }).click();
}

/** Starts a normal authenticated session using the configured password. */
async function signIn(page: Page, number: string, password: string) {
  await page.getByLabel("Mobile number").fill(number);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Uses the normal authenticated REST contract for the integrated role setup and revocation. */
async function changeAccess(page: Page, action: string, data: object) {
  const response = await page.request.post(authorizationApi + action, {
    headers: { Origin: developmentURL },
    data,
  });
  expect(response.ok()).toBe(true);
  return (await response.json()).data.id as number;
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("registers a verified customer and requires normal sign-in before showing the owned profile", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const number = mobile();
  const password = credential();
  const name = "Test Customer " + randomUUID().slice(0, 6);
  for (const [locale, title] of [
    ["fa", "ایجاد حساب مشتری"],
    ["ar", "إنشاء حساب عميل"],
  ] as const) {
    await page.context().addCookies([{ name: "pf-locale", value: locale, url: developmentURL }]);
    await page.goto(developmentURL + "/auth/register");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  await page.context().addCookies([{ name: "pf-locale", value: "en", url: developmentURL }]);
  await page.goto(developmentURL + "/auth/login");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("link", { name: "Create customer account" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Activate account" })).toHaveCount(0);
  await page.goto(developmentURL + "/auth/register");
  await expect(page).toHaveURL(/\/auth\/register$/);
  await verify(page, number, "registration");
  const staffRegistration = await page.request.post(
    developmentURL + "/api/v1/provisioning/registration/complete",
    {
      headers: { Origin: developmentURL },
      data: {
        mobile: number,
        name,
        password,
        confirmation: password,
        accountTypeId: 101,
        roleIds: [201],
      },
    },
  );
  expect(staffRegistration.status()).toBe(400);
  expect(staffRegistration.headers()["set-cookie"]).toBeUndefined();
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Review change" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Display name")).toHaveValue(name);
  await page.getByRole("button", { name: "Review change" }).click();
  await confirm(page);
  await expect(page).toHaveURL(/\/auth\/login\?switch=1$/);
  expect(
    (await page.context().cookies()).some(({ name }) =>
      /^pf-(access|refresh|registration)$/.test(name),
    ),
  ).toBe(false);
  await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
  await signIn(page, number, password);
  await expect(page).toHaveURL(/\/customer\/dashboard$/);
  await expect(page.getByRole("heading", { name: name.toLowerCase(), exact: true })).toBeVisible();
  await expect(page.getByText("C-1001", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Manage accounts" })).toHaveCount(0);
  const administrator = await browser.newContext();
  try {
    const admin = await administrator.newPage();
    await signInWithFixture(admin, "Admin");
    const response = await admin.request.get(authorizationApi + "audit?search=account.register");
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    expect(data.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "account.register", label: "applied" }),
      ]),
    );
  } finally {
    await administrator.close();
  }
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("provisions, activates, deactivates and reactivates staff in separate browser sessions", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const recipient = await browser.newContext();
  const second = await browser.newContext();
  const user = await recipient.newPage();
  const number = mobile();
  const password = credential();
  const name = "Test Staff " + randomUUID().slice(0, 6);
  const role = "StaffLifecycle-" + randomUUID().slice(0, 8);
  try {
    await signInWithFixture(page, "Admin");
    const roleId = await changeAccess(page, "role.create", {
      code: role,
      label: role,
      accountTypeId: 101,
      description: "",
    });
    const permissions = await Promise.all(
      ["staff.access", "dashboard.view", "authorization.audit.view"].map(async (code) => {
        const response = await page.request.get(authorizationApi + "permissions?search=" + code);
        expect(response.ok()).toBe(true);
        const { data } = await response.json();
        return data.items.find((entry: { code: string }) => entry.code === code).id as number;
      }),
    );
    for (const permissionId of permissions)
      await changeAccess(page, "assignment.rolePermissionGrant", { roleId, permissionId });
    await page.getByRole("link", { name: "Manage accounts" }).click();
    await expect(page).toHaveURL(/\/staff\/settings\/accounts$/);
    await page.getByRole("link", { name: "Provision account" }).click();
    await expect(page).toHaveURL(/\/staff\/settings\/accounts\/create$/);
    await page.getByLabel("Display name").fill(name);
    await page.getByLabel("Mobile number").fill(number);
    await page.getByRole("checkbox", { name: role.toLowerCase(), exact: true }).check();
    await page.getByRole("button", { name: "Review change" }).click();
    await confirm(page);
    await expect(page.getByText("Change applied.")).toBeVisible();
    await page.getByRole("link", { name: "Accounts", exact: true }).click();
    await expect(page.getByRole("link", { name: "Development Admin", exact: true })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search" }).fill(name);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const row = page.getByRole("row").filter({ hasText: name.toLowerCase() });
    await expect(row.getByText("Pending activation")).toBeVisible();
    await row.getByRole("link", { name: name.toLowerCase(), exact: true }).click();
    await expect(page.getByText("Invitation expires")).toBeVisible();

    await recipient.addCookies([{ name: "pf-locale", value: "en", url: developmentURL }]);
    await user.goto(developmentURL + "/auth/activate");
    await verify(user, number, "activation");
    await user.getByLabel("New password", { exact: true }).fill(password);
    await user.getByLabel("Confirm password").fill(password);
    await user.getByRole("button", { name: "Review change" }).click();
    await confirm(user);
    await expect(user).toHaveURL(/\/auth\/login\?switch=1$/);
    await signIn(user, number, password);
    await expect(user).toHaveURL(/\/staff\/dashboard$/);
    await expect(user.getByRole("link", { name: "Manage accounts" })).toHaveCount(0);
    expect((await user.request.get(authorizationApi + "audit")).status()).toBe(200);
    expect((await user.request.get(authorizationApi + "roles")).status()).toBe(403);
    const secondUser = await second.newPage();
    await second.addCookies([{ name: "pf-locale", value: "en", url: developmentURL }]);
    await secondUser.goto(developmentURL + "/auth/login");
    await signIn(secondUser, number, password);
    await expect(secondUser).toHaveURL(/\/staff\/dashboard$/);
    await changeAccess(page, "assignment.rolePermissionRevoke", {
      roleId,
      permissionId: permissions[2],
    });
    expect((await user.request.get(authorizationApi + "audit")).status()).toBe(403);
    expect((await secondUser.request.get(authorizationApi + "audit")).status()).toBe(403);

    await page.reload();
    await page.getByRole("button", { name: "Account lifecycle actions" }).click();
    await page.getByRole("button", { name: "Deactivate account", exact: true }).click();
    await confirm(page);
    await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
    expect((await user.request.get(authorizationApi + "audit")).status()).toBe(401);
    expect((await secondUser.request.get(authorizationApi + "audit")).status()).toBe(401);
    for (const action of [
      "account.provisionStaff",
      "account.activate",
      "account.deactivate",
      "assignment.rolePermissionRevoke",
    ]) {
      const response = await page.request.get(authorizationApi + "audit?search=" + action);
      expect(response.ok()).toBe(true);
      const { data } = await response.json();
      expect(data.items).toEqual(
        expect.arrayContaining([expect.objectContaining({ code: action, label: "applied" })]),
      );
    }
    await page.getByRole("button", { name: "Account lifecycle actions" }).click();
    await page.getByRole("button", { name: "Reactivate account", exact: true }).click();
    await confirm(page);
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await user.goto(developmentURL + "/staff/dashboard");
    await expect(user).toHaveURL(/\/auth\/login/);
    expect((await request.get("/api/v1/staff/accounts/list")).status()).toBe(404);
    expect(
      (
        await request.post("/api/v1/provisioning/registration/request", {
          data: { mobile: number },
        })
      ).status(),
    ).toBe(404);
  } finally {
    await recipient.close();
    await second.close();
  }
});
