import { expect, test } from "./qa-test";
import { developmentAccount, developmentURL, signInWithFixture } from "./development-identity";

test.use({ baseURL: developmentURL });

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("signs in independently as customer and staff and switches with credentials", async ({
  browser,
  page,
}) => {
  const staff = await browser.newContext();
  try {
    await page.context().addCookies([{ name: "pf-locale", value: "en", url: developmentURL }]);
    await page.goto("/customer/dashboard");
    await expect(page).toHaveURL(/\/auth\/login$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    for (const name of [
      "Admin",
      "Seller A",
      "Seller B",
      "Customer A",
      "Customer B",
      "Accountant",
    ]) {
      await expect(page.getByRole("button", { name: "Development " + name })).toHaveCount(0);
    }
    await expect(page.getByLabel("Mobile number")).toHaveValue("");
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    const show = page.getByRole("button", { name: "Show password" });
    await expect(show).toBeEnabled();
    await show.press("Enter");
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).press("Enter");
    await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "password");
    await signInWithFixture(page, "Customer A");
    await expect(page).toHaveURL(/\/customer\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Customer dashboard" })).toBeVisible();
    await expect(page.getByText("C-1001")).toBeVisible();
    await expect(page.getByText("C-1002")).toHaveCount(0);

    const staffPage = await staff.newPage();
    await signInWithFixture(staffPage, "Accountant");
    await expect(staffPage.getByRole("heading", { name: "Staff dashboard" })).toBeVisible();
    await expect(staffPage.getByText("Working as Development Accountant.")).toBeVisible();
    await expect(staffPage.getByRole("link", { name: "Manage Orders" })).toHaveCount(0);
    expect((await staffPage.request.get(developmentURL + "/api/v1/staff/orders")).status()).toBe(
      403,
    );
    expect((await page.request.get("/api/v1/staff/orders")).status()).toBe(401);

    await page.goto("/staff/dashboard");
    await expect(page).toHaveURL(/\/customer\/dashboard$/);
    await staffPage.goto(developmentURL + "/customer/dashboard");
    await expect(staffPage).toHaveURL(/\/staff\/dashboard$/);
    await page.goto("/auth/login");
    await expect(page).toHaveURL(/\/customer\/dashboard$/);
    const session = (await page.context().cookies()).find((cookie) => cookie.name === "pf-access");
    expect(session).toMatchObject({ httpOnly: true, sameSite: "Strict" });
    expect(await page.evaluate(() => document.cookie)).not.toContain("pf-access");

    await signInWithFixture(page, "Customer B", true);
    await expect(page.getByText("C-1002")).toBeVisible();
    await expect(page.getByText("C-1001")).toHaveCount(0);
    expect(
      (await page.context().cookies()).find((cookie) => cookie.name === "pf-access")?.value,
    ).not.toBe(session?.value);
    await staffPage.reload();
    await expect(staffPage.getByText("Working as Development Accountant.")).toBeVisible();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/auth\/login$/);
    await staffPage.reload();
    await expect(staffPage.getByText("Working as Development Accountant.")).toBeVisible();
  } finally {
    await staff.close();
  }
});

test("rejects the removed selector and legacy cookies and keeps private fixtures off HTTP", async ({
  request,
}) => {
  const removed = await request.post("/api/dev/session", {
    headers: { Origin: developmentURL },
    form: { identity: "1" },
  });
  expect(removed.status()).toBe(404);
  expect(removed.headers()["set-cookie"]).toBeUndefined();
  expect(
    (
      await request.get("/api/v1/staff/orders", {
        headers: { Cookie: "pf-dev-session=" + "a".repeat(43) },
      })
    ).status(),
  ).toBe(401);
  for (const file of ["manual-login-accounts.json", "synthetic-password-hashes.json"])
    expect((await request.get("/data/local/" + file)).status()).toBe(404);
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("denies ordinary password sign-in for pending and inactive accounts", async ({ request }) => {
  for (const name of ["Inactive Staff", "Inactive Customer", "Pending Staff", "Pending Customer"]) {
    const account = await developmentAccount(name);
    const response = await request.post("/api/v1/auth/password", {
      headers: { Origin: developmentURL },
      data: { mobile: account.mobile, password: account.password ?? "unconfigured-password" },
    });
    expect(response.status()).toBe(401);
    expect(response.headers()["set-cookie"]).toBeUndefined();
  }
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("enforces authentication independently at every protected staff REST handler", async ({
  request,
}) => {
  const order = "orders/6e5f8bad-2c10-4f82-a151-823ffb349baa";
  const methods = [
    ["GET", "orders"],
    ["POST", "orders"],
    ["GET", order],
    ["PATCH", order],
    ["POST", order],
    ["GET", order + "/invoice"],
    ["POST", "orders/quote"],
    ["GET", "orders/options?kind=customers"],
    ["GET", "catalog?mode=selection"],
    ["GET", "accounts/list"],
    ["GET", "accounts/detail?id=1"],
    ["GET", "accounts/roles"],
    ["POST", "accounts/account.deactivate"],
    ["GET", "authorization/actions"],
    ["POST", "authorization/role.create"],
  ] as const;
  for (const [method, path] of methods) {
    const response = await request.fetch(developmentURL + "/api/v1/staff/" + path, {
      method,
      headers: { Origin: developmentURL },
      data: method === "GET" ? undefined : {},
    });
    expect(response.status(), method + " " + path).toBe(401);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
  }
});
