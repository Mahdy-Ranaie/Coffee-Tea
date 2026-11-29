import { expect, type Page } from "@playwright/test";

export const developmentURL = "http://127.0.0.1:3101";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Starts a synthetic session through the same selector used by a local browser. */
export async function openDevelopmentIdentity(page: Page, identity: string) {
  await page.context().addCookies([{ name: "pf-locale", value: "en", url: developmentURL }]);
  await page.goto(developmentURL + "/auth/login");
  await page.getByRole("button", { name: "Development " + identity, exact: true }).click();
  await expect(page).toHaveURL(/\/(?:staff|customer)\/dashboard$/);
}
