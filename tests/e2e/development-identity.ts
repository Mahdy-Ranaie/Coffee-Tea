import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

export const developmentURL = "http://127.0.0.1:3101";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Reads credentials from the isolated Playwright inventory in the test runner. */
export async function developmentAccount(identity: string) {
  const { accounts } = JSON.parse(
    await readFile("data/local/playwright/manual-login-accounts.json", "utf8"),
  ) as {
    accounts: { name: string; mobile: string; password?: string }[];
  };
  const account = accounts.find(({ name }) => name === "Development " + identity);
  if (!account) throw new Error("Unknown synthetic test account.");
  return account;
}

/** Enters test credentials through the same form and server workflow used by the owner. */
export async function signInWithFixture(page: Page, identity: string, switchUser = false) {
  const account = await developmentAccount(identity);
  if (!account.password) throw new Error("The fixture has no configured password.");
  await page.context().addCookies([{ name: "pf-locale", value: "en", url: developmentURL }]);
  await page.goto(developmentURL + "/auth/login" + (switchUser ? "?switch=1" : ""));
  await page.getByRole("textbox", { name: "Mobile number" }).fill(account.mobile);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/(?:staff|customer)\/dashboard$/);
}
