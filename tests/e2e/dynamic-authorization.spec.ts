import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { developmentURL, openDevelopmentIdentity } from "./development-identity";

const api = developmentURL + "/api/v1/staff/authorization/";

/** Confirms the currently visible authorization change. */
async function applyChange(page: Page) {
  await page.getByRole("alertdialog").getByRole("button", { name: "Apply change" }).click();
  await expect(page.getByText("Change applied.", { exact: true })).toBeVisible();
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("manages and immediately revokes a grant in separate active browser sessions", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const other = await browser.newContext();
  try {
    const accountant = await other.newPage();
    await openDevelopmentIdentity(accountant, "Accountant");
    await expect(accountant.getByRole("link", { name: "Access settings" })).toHaveCount(0);
    expect((await accountant.request.get(api + "audit")).status()).toBe(403);

    await openDevelopmentIdentity(page, "Admin");
    await page.getByRole("link", { name: "Access settings" }).click();
    await expect(page).toHaveURL(/\/staff\/settings\/roles$/);
    const code = "AuditReviewer-" + randomUUID().slice(0, 8);
    await page.getByLabel("Code", { exact: true }).fill(code);
    await page.getByLabel("Display name").fill("Audit reviewer");
    await page.getByRole("button", { name: "Review change" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByLabel("Code", { exact: true })).toHaveValue(code);
    await page.getByRole("button", { name: "Review change" }).click();
    await applyChange(page);
    const roles = await (await page.request.get(api + "roles?search=" + code)).json();
    const roleId = roles.data.items[0].id;
    const permissions = await (
      await page.request.get(api + "permissions?search=authorization.audit.view")
    ).json();
    const permissionId = permissions.data.items[0].id;

    await page.getByRole("link", { name: "Assignments", exact: true }).click();
    const grantPermission = page
      .locator("form")
      .filter({ has: page.getByRole("heading", { name: "Assign permission", exact: true }) });
    await grantPermission.getByLabel("Role ID").fill(String(roleId));
    await grantPermission.getByLabel("Permission ID").fill(String(permissionId));
    await grantPermission.getByRole("button", { name: "Review change" }).click();
    await applyChange(page);
    const grantRole = page
      .locator("form")
      .filter({ has: page.getByRole("heading", { name: "Assign role", exact: true }) });
    await grantRole.getByLabel("Account ID").fill("6");
    await grantRole.getByLabel("Role ID").fill(String(roleId));
    await grantRole.getByRole("button", { name: "Review change" }).click();
    await applyChange(page);

    expect((await accountant.request.get(api + "audit")).ok()).toBe(true);
    await accountant.reload();
    await accountant.getByRole("link", { name: "Access settings" }).click();
    await expect(accountant.getByRole("heading", { name: "Authorization audit" })).toBeVisible();
    await expect(accountant.getByRole("link", { name: "Roles", exact: true })).toHaveCount(0);
    await page
      .getByRole("row")
      .filter({ hasText: code })
      .getByRole("button", { name: "Revoke" })
      .click();
    await applyChange(page);
    expect((await accountant.request.get(api + "audit")).status()).toBe(403);
    await accountant.goto(developmentURL + "/staff/dashboard");
    await expect(accountant.getByRole("link", { name: "Access settings" })).toHaveCount(0);
  } finally {
    await other.close();
  }
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("keeps the registry read-only and enforces origin, locale and production boundaries", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await openDevelopmentIdentity(page, "Admin");
  await page.goto(developmentURL + "/staff/settings/actions");
  await expect(page.getByText("Synchronized with executable actions")).toBeVisible();
  expect(
    (
      await page.request.post(api + "actions", {
        headers: { Origin: developmentURL },
        data: { permissionId: 1 },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await page.request.post(api + "role.create", {
        headers: { Origin: "https://foreign.invalid" },
        data: { code: "ForeignRole" },
      })
    ).status(),
  ).toBe(403);
  for (const [locale, title] of [
    ["fa", "فهرست عملیات"],
    ["ar", "سجل العمليات"],
  ] as const) {
    await page.context().addCookies([{ name: "pf-locale", value: locale, url: developmentURL }]);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  }
  expect((await request.get("/api/v1/staff/authorization/actions")).status()).toBe(404);
});
