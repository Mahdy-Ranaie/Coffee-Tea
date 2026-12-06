import { expect, test } from "./qa-test";
import { developmentURL } from "./development-identity";

test.use({ baseURL: developmentURL });

test("requires a verified profile session and never accepts a subject from the URL", async ({
  page,
}) => {
  for (const [locale, direction] of [
    ["en", "ltr"],
    ["fa", "rtl"],
    ["ar", "rtl"],
  ]) {
    await page.context().addCookies([{ name: "pf-locale", value: locale, url: developmentURL }]);
    await page.goto("/account/profile?accountId=1&customerId=2");
    await expect(page).toHaveURL(/\/auth\/login$/);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("html")).toHaveAttribute("dir", direction);
    await expect(page.locator("#customer-profile")).toHaveCount(0);
  }
  await page
    .context()
    .addCookies([{ name: "pf-access", value: "invalid-test-token", url: developmentURL }]);
  await page.goto("/account/profile");
  await expect(page).toHaveURL(/\/auth\/login$/);
});
