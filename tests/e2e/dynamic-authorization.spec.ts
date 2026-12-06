import { randomUUID } from "node:crypto";
import { expect, test } from "./qa-test";
import { type Page } from "@playwright/test";
import { developmentURL, signInWithFixture } from "./development-identity";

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
    await signInWithFixture(accountant, "Accountant");
    await expect(accountant.getByRole("link", { name: "Access settings" })).toHaveCount(0);
    expect((await accountant.request.get(api + "audit")).status()).toBe(403);

    await signInWithFixture(page, "Admin");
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
    const roleRow = page.getByRole("row").filter({ hasText: code });
    await page.getByRole("searchbox", { name: "Search" }).fill(code);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await roleRow.getByRole("button", { name: /^Actions · / }).click();
    await roleRow.getByRole("link", { name: "Role permissions" }).click();
    await expect(page).toHaveURL(new RegExp("assignments\\?role=" + roleId + "$"));
    const tabs = page.getByRole("navigation", { name: "Assignments", exact: true });
    await expect(tabs.getByRole("link", { name: "Role permissions" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const details = page.getByRole("region", { name: "Role details" });
    await expect(details.getByText(code, { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Account roles" })).toHaveCount(0);
    const permissions = page.getByRole("region", { name: "Role permissions", exact: true });
    await page.getByRole("combobox", { name: "Module", exact: true }).selectOption("audit");
    await page.getByRole("combobox", { name: "Permission type", exact: true }).selectOption("READ");
    const permission = permissions.getByRole("row").filter({ hasText: "authorization.audit.view" });
    await expect(permission.getByText("Unassigned", { exact: true })).toBeVisible();
    await permission.getByRole("button", { name: /^Actions · / }).click();
    await permission.getByRole("button", { name: "Assign permission", exact: true }).click();
    await applyChange(page);
    await expect(permission.getByText("Assigned", { exact: true })).toBeVisible();
    await tabs.getByRole("link", { name: "Account roles" }).click();
    await expect(permissions).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Search" }).fill("Development Accountant");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const assigned = page
      .getByRole("region", { name: "Account roles", exact: true })
      .getByRole("row")
      .filter({ has: page.getByRole("cell", { name: "6", exact: true }) });
    await assigned.getByRole("button", { name: "Actions · 6", exact: true }).click();
    await assigned.getByRole("button", { name: "Assign role", exact: true }).click();
    await applyChange(page);

    expect((await accountant.request.get(api + "audit")).ok()).toBe(true);
    await accountant.reload();
    await accountant.getByRole("link", { name: "Access settings" }).click();
    await expect(accountant.getByRole("heading", { name: "Authorization audit" })).toBeVisible();
    await expect(accountant.getByRole("link", { name: "Roles", exact: true })).toHaveCount(0);
    await assigned.getByRole("button", { name: /^Actions · / }).click();
    await assigned.getByRole("button", { name: "Revoke", exact: true }).click();
    await applyChange(page);
    await expect(assigned.getByText("Unassigned", { exact: true })).toBeVisible();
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
  await signInWithFixture(page, "Admin");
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

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("separates regular Admin order management from protected Super Admin access", async ({
  browser,
}) => {
  for (const [name, expected] of [
    ["Admin A", 403],
    ["Admin B", 403],
    ["Super Admin B", 200],
  ] as const) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await signInWithFixture(page, name);
      await expect(
        page
          .getByRole("navigation", { name: "Staff" })
          .getByRole("link", { name: "Manage Orders" }),
      ).toBeVisible();
      expect((await page.request.get(api + "roles")).status()).toBe(expected);
    } finally {
      await context.close();
    }
  }
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("creates and deactivates an unassigned permission through the administration UI", async ({
  page,
}) => {
  await signInWithFixture(page, "Admin");
  await page.goto(developmentURL + "/staff/settings/permissions");
  const code = "qa.permission.case" + randomUUID().slice(0, 8);
  await page.getByLabel("Code", { exact: true }).fill("uppercase.invalid-code");
  await page.getByLabel("Display name").fill("QA permission");
  await page.getByRole("button", { name: "Review change" }).click();
  await expect(page.getByText(/Use a permission code such as orders.viewOwn/)).toBeVisible();
  await expect(page.getByLabel("Code", { exact: true })).toBeFocused();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await page.getByLabel("Code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Review change" }).click();
  await applyChange(page);
  await expect(page.getByRole("row").nth(1)).toBeVisible();
  await page.getByRole("searchbox", { name: "Search" }).fill(code);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const row = page.getByRole("row").filter({ hasText: code });
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
  const actions = row.getByRole("button", { name: "Actions · " + code, exact: true });
  await actions.click();
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const edit = page
    .locator("form")
    .filter({ has: page.getByRole("heading").filter({ hasText: code }) });
  await edit.getByLabel("Display name").fill("Updated permission");
  await page.route(
    "**/api/v1/staff/authorization/permission.update",
    (route) => route.fulfill({ status: 409, json: { ok: false, error: { code: "CONFLICT" } } }),
    { times: 1 },
  );
  await edit.getByRole("button", { name: "Review change" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Apply change" }).click();
  await expect(dialog.getByText(/conflicts with an existing record/)).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(edit.getByLabel("Display name")).toHaveValue("Updated permission");
  await edit.getByRole("button", { name: "Review change" }).click();
  await applyChange(page);
  await expect(row.getByText("updated permission", { exact: true })).toBeVisible();
  await edit.getByRole("button", { name: "Cancel" }).click();
  await actions.focus();
  await actions.press("Enter");
  await actions.press("Tab");
  await expect(row.getByRole("button", { name: "Edit", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(actions).toBeFocused();
  await expect(row.getByRole("button", { name: "Deactivate", exact: true })).toHaveCount(0);
  await actions.click();
  await row.getByRole("button", { name: "Deactivate", exact: true }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(actions).toBeFocused();
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
  await actions.click();
  await row.getByRole("button", { name: "Deactivate", exact: true }).click();
  await applyChange(page);
  await expect(row.getByText("Inactive", { exact: true })).toBeVisible();
  await actions.click();
  await expect(row.getByRole("button", { name: "Deactivate", exact: true })).toHaveCount(0);
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("displays independent role titles with direction and no fallback into an empty title", async ({
  page,
}) => {
  await signInWithFixture(page, "Admin");
  const items = [
    {
      id: 501,
      code: "TitleFa",
      label: "Legacy role",
      displayLabel: "عنوان",
      isActive: true,
      roleTitles: { titleFa: "عنوان", titleEn: null },
    },
    {
      id: 502,
      code: "TitleEn",
      label: "Second legacy role",
      displayLabel: "english title",
      isActive: true,
      roleTitles: { titleFa: null, titleEn: "english title" },
    },
    { id: 503, code: "LegacyRole", label: "Legacy only", isActive: true },
  ];
  await page.route(
    (url) => url.pathname === "/api/v1/staff/authorization/roles",
    (route) =>
      route.fulfill({
        json: {
          ok: true,
          data: { items, total: items.length, page: 1, pageSize: 10, totalPages: 1 },
        },
      }),
  );
  await page.goto(developmentURL + "/staff/settings/roles");
  await expect(page.getByRole("columnheader", { name: "Persian title" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "English title" })).toBeVisible();
  const fa = page.getByRole("row").filter({ hasText: "TitleFa" });
  await expect(fa.locator('[lang="fa"][dir="rtl"]')).toHaveText("عنوان");
  await expect(fa.locator('[lang="en"][dir="ltr"]')).toHaveText("—");
  const en = page.getByRole("row").filter({ hasText: "TitleEn" });
  await expect(en.locator('[lang="fa"][dir="rtl"]')).toHaveText("—");
  await expect(en.locator('[lang="en"][dir="ltr"]')).toHaveText("english title");
  const legacy = page.getByRole("row").filter({ hasText: "LegacyRole" });
  await expect(legacy.getByRole("cell", { name: "Legacy only" })).toBeVisible();
  await expect(legacy.locator("[lang]")).toHaveText(["—", "—"]);
});
