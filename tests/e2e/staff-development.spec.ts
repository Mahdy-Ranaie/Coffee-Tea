import { expect, test } from "@playwright/test";

const developmentURL = "http://127.0.0.1:3101";

test.use({ baseURL: developmentURL });

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("opens the staff dashboard directly using the explicitly enabled development identity", async ({
  page,
}) => {
  await page.context().addCookies([{ name: "pf-locale", value: "en", url: developmentURL }]);

  const response = await page.goto("/staff/dashboard");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/staff\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Staff dashboard" })).toBeVisible();
  await expect(page.getByText("Development mode", { exact: true })).toBeVisible();
  await expect(page.getByText("Working as Development Super Admin.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);

  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("link", { name: /^Staff/ }).click();
  await expect(page).toHaveURL(/\/staff\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Staff dashboard" })).toBeVisible();
});

test("redirects the sign-in page to the dashboard when development authentication is enabled", async ({
  page,
}) => {
  await page.goto("/auth/login");
  await expect(page).toHaveURL(/\/staff\/dashboard$/);
  await expect(page.getByText("Development Super Admin")).toBeVisible();
});
