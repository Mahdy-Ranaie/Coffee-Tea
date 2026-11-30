import { expect, test } from "./qa-test";
import { developmentURL, signInWithFixture } from "./development-identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
for (const { pagePath, endpoint, label } of [
  { pagePath: "accounts", endpoint: "accounts/list", label: "Accounts" },
  { pagePath: "roles", endpoint: "authorization/roles", label: "Roles" },
]) {
  test(`shows loading, failure, empty search and retry in the ${label} grid`, async ({ page }) => {
    await signInWithFixture(page, "Admin");
    await page.goto(developmentURL + "/staff/settings/" + pagePath);
    const grid = page.getByRole("region", { name: label, exact: true });
    await expect(grid.getByRole("row").nth(1)).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search", exact: true });
    const emptySearch = "qa-no-such-entry";
    const matchesSearch = (url: URL) =>
      url.pathname === "/api/v1/staff/" + endpoint &&
      url.searchParams.get("search") === emptySearch;
    let release!: () => void;
    let intercepted!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const requestStarted = new Promise<void>((resolve) => {
      intercepted = resolve;
    });
    let recover = false;
    await page.route(matchesSearch, async (route) => {
      if (recover) {
        await route.continue();
        return;
      }
      intercepted();
      await held;
      await route.fulfill({ status: 503, json: { ok: false, error: { code: "UNAVAILABLE" } } });
    });
    const failed = page.waitForResponse(
      (response) => matchesSearch(new URL(response.url())) && response.status() === 503,
    );
    await search.fill(emptySearch);
    await search.press("Enter");
    try {
      await requestStarted;
      await expect(grid).toHaveAttribute("aria-busy", "true");
      await expect(grid.getByRole("status")).toContainText(/loading/i);
    } finally {
      release();
    }
    await failed;
    await expect(grid.getByRole("alert")).toBeVisible();
    recover = true;
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(grid.getByRole("alert")).toHaveCount(0);
    await expect(grid.getByRole("status")).toContainText(/no (?:records|results|items)/i);
    await expect(search).toHaveValue(emptySearch);
    await search.clear();
    await search.press("Enter");
    await expect(grid.getByRole("status")).toHaveCount(0);
    await expect(grid.getByRole("row").nth(1)).toBeVisible();
  });
}
