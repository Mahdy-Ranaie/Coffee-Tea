import { expect, test } from "@playwright/test";
import { developmentURL, openDevelopmentIdentity } from "./development-identity";

test.use({ baseURL: developmentURL });

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("selects independent customer and staff sessions and switches explicitly", async ({
  browser,
  page,
}) => {
  const staff = await browser.newContext();
  try {
    await page.context().addCookies([{ name: "pf-locale", value: "en", url: developmentURL }]);
    await page.goto("/customer/dashboard");
    await expect(page).toHaveURL(/\/auth\/login$/);
    await expect(
      page.getByRole("heading", { name: "Choose a development identity" }),
    ).toBeVisible();
    for (const name of [
      "Admin",
      "Seller A",
      "Seller B",
      "Customer A",
      "Customer B",
      "Accountant",
    ]) {
      await expect(page.getByRole("button", { name: "Development " + name })).toBeVisible();
    }
    await page.getByRole("button", { name: "Development Customer A" }).click();
    await expect(page).toHaveURL(/\/customer\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Customer dashboard" })).toBeVisible();
    await expect(page.getByText("C-1001")).toBeVisible();
    await expect(page.getByText("C-1002")).toHaveCount(0);

    const staffPage = await staff.newPage();
    await openDevelopmentIdentity(staffPage, "Accountant");
    await expect(staffPage.getByRole("heading", { name: "Staff dashboard" })).toBeVisible();
    await expect(staffPage.getByText("Working as Development Accountant.")).toBeVisible();
    await expect(staffPage.getByRole("link", { name: "Manage orders" })).toHaveCount(0);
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
    const session = (await page.context().cookies()).find(
      (cookie) => cookie.name === "pf-dev-session",
    );
    expect(session).toMatchObject({ httpOnly: true, sameSite: "Strict" });
    expect(await page.evaluate(() => document.cookie)).not.toContain("pf-dev-session");

    await page.getByRole("link", { name: "Switch user" }).click();
    await page.getByRole("button", { name: "Development Customer B" }).click();
    await expect(page.getByText("C-1002")).toBeVisible();
    await expect(page.getByText("C-1001")).toHaveCount(0);
    expect(
      (await page.context().cookies()).find((cookie) => cookie.name === "pf-dev-session")?.value,
    ).not.toBe(session?.value);
    await staffPage.reload();
    await expect(staffPage.getByText("Working as Development Accountant.")).toBeVisible();
  } finally {
    await staff.close();
  }
});

test("rejects cross-origin and invalid local selections", async ({ request }) => {
  const crossOrigin = await request.post("/api/dev/session", {
    headers: { Origin: "https://example.invalid" },
    form: { identity: "1" },
  });
  expect(crossOrigin.status()).toBe(403);
  const invalid = await request.post("/api/dev/session", {
    headers: { Origin: developmentURL },
    form: { identity: "999" },
  });
  expect(invalid.status()).toBe(400);
});
