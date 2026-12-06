import { expect, test } from "./qa-test";
import { type Page } from "@playwright/test";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
async function openEnglishDemo(page: Page) {
  await page
    .context()
    .addCookies([{ name: "pf-locale", value: "en", url: "http://127.0.0.1:3100" }]);
  await page.goto("/demo");
  await expect(page.getByRole("cell", { name: "PF-001", exact: true })).toBeVisible();
}

test("serves public and customer pages and closes staff access in production even with the flag", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByRole("combobox", { name: "زبان" }).selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("link", { name: /^Customer/ }).click();
  await expect(page).toHaveURL(/\/catalog$/);
  await page.getByRole("link", { name: "Customer" }).click();
  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Development Customer A" })).toHaveCount(0);
  const selector = await page.request.post("/api/dev/session", { form: { identity: "1" } });
  expect(selector.status()).toBe(404);
  await page.getByRole("link", { name: "Product Flow" }).click();
  await page.getByRole("link", { name: /^Staff/ }).click();
  await expect(page).toHaveURL(/\/auth\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Development mode", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Development Admin")).toHaveCount(0);
});

test("keeps the mobile RTL grid within the viewport, supports Arabic and saves themes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/demo");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("dir", "rtl");
  await expect(html).toHaveCSS("color-scheme", "dark");
  await page.getByRole("combobox", { name: "پوسته" }).selectOption("light");
  await expect(html).toHaveCSS("color-scheme", "light");
  await page.getByRole("combobox", { name: "زبان" }).selectOption("ar");
  await expect(html).toHaveAttribute("lang", "ar");
  await page.reload();
  await expect(html).toHaveAttribute("dir", "rtl");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("heading", { name: "استعراض السجلات التجريبية" })).toBeVisible();
  const table = page.getByRole("region", { name: "استعراض السجلات التجريبية" });
  expect(await table.evaluate((element) => element.scrollWidth)).toBeGreaterThan(
    await table.evaluate((element) => element.clientWidth),
  );
  expect(await html.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole("combobox", { name: "اللغة" }).selectOption("en");
  await expect(html).toHaveAttribute("dir", "ltr");
  expect(await html.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(375);
});

test("reports loading and errors, then refreshes without losing filters", async ({ page }) => {
  await openEnglishDemo(page);
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 13")).toBeVisible();

  const pattern = "**/api/v1/demo/items?*";
  let signalStarted: () => void = () => {};
  let releaseError: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    signalStarted = resolve;
  });
  const released = new Promise<void>((resolve) => {
    releaseError = resolve;
  });
  await page.route(
    pattern,
    async (route) => {
      signalStarted();
      await released;
      await route.fulfill({ status: 503, json: { ok: false } });
    },
    { times: 1 },
  );
  await page.getByRole("combobox", { name: "Category" }).selectOption("tea");
  try {
    await started;
    await expect(page.getByText("Loading records…")).toBeVisible();
  } finally {
    releaseError();
  }
  await expect(
    page.getByRole("alert").filter({ hasText: "Could not load records. Try refreshing." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("Matching records · 62")).toBeVisible();
  await expect(page.getByText("Page 1 of 7")).toBeVisible();
  await page.getByRole("combobox", { name: "Availability" }).selectOption("unavailable");
  await expect(page.getByText("Matching records · 21")).toBeVisible();
  await page.getByRole("combobox", { name: "Rows per page" }).selectOption("25");
  await expect(page.getByText("Page 1 of 1")).toBeVisible();
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await expect(page.getByRole("columnheader", { name: "Code" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await expect(page.getByRole("columnheader", { name: "Code" })).toHaveAttribute(
    "aria-sort",
    "descending",
  );
  await page.getByRole("searchbox").fill("missing");
  await page.getByRole("button", { name: "Search catalog" }).click();
  await expect(page.getByText("No records match these filters.")).toBeVisible();
});

test("validates drafts, starts with safe focus, and cancels without a mutation", async ({
  page,
}) => {
  await openEnglishDemo(page);
  const input = page.getByRole("textbox", { name: "Sample name" });
  const review = page.getByRole("button", { name: "Review change" });
  await input.fill("x");
  await review.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Use at least two characters." }),
  ).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(input).toHaveValue("x");
  await input.fill("Session Blend");
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts += 1;
  });
  await review.click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(review).toBeFocused();
  await expect(input).toHaveValue("Session Blend");
  await expect(page.getByRole("cell", { name: "House Blend" }).first()).toBeVisible();
  expect(posts).toBe(0);
});

test("the generic modal traps keyboard focus and returns it to the trigger", async ({ page }) => {
  await openEnglishDemo(page);
  const trigger = page.getByRole("button", { name: "About the sample records" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "About the sample records" });
  const close = dialog.getByRole("button", { name: "Close" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("keeps the draft after failure and saves once without reloading or resetting grid state", async ({
  page,
}) => {
  await openEnglishDemo(page);
  await page.getByRole("combobox", { name: "Category" }).selectOption("coffee");
  await expect(page.getByText("Matching records · 62")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Page 2 of 7")).toBeVisible();

  const origin = await page.evaluate(() => performance.timeOrigin);
  const input = page.getByRole("textbox", { name: "Sample name" });
  await input.fill("Session Blend");
  await page.getByRole("button", { name: "Review change" }).click();
  const dialog = page.getByRole("alertdialog");
  const save = dialog.getByRole("button", { name: "Save", exact: true });

  let actionRequests = 0;
  let releaseSave: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  await page.route("**/demo", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    actionRequests += 1;
    if (actionRequests === 1) return route.abort();
    await released;
    return route.continue();
  });

  await save.click();
  await expect(dialog.getByRole("alert")).toHaveText("Could not save the sample name. Try again.");
  await expect(page.locator('input[name="label"]')).toHaveValue("Session Blend");
  await save.click();
  try {
    const saving = dialog.getByRole("button", { name: "Saving…" });
    await expect(saving).toHaveAttribute("aria-disabled", "true");
    await saving.press("Enter");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
  } finally {
    releaseSave();
  }
  await expect(dialog).toHaveCount(0);
  await expect(input).toHaveValue("session blend");
  expect(actionRequests).toBe(2);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveValue("coffee");
  await expect(page.getByText("Page 2 of 7")).toBeVisible();
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.getByRole("cell", { name: "session blend" })).toBeVisible();
});

test("serves the real REST route with a bounded page and typed request errors", async ({
  request,
}) => {
  const page = await request.get("/api/v1/demo/items?pageSize=25&page=2");
  expect(page.status()).toBe(200);
  expect(page.headers()["cache-control"]).toContain("no-store");
  expect(await page.json()).toMatchObject({
    ok: true,
    data: { total: 124, page: 2, pageSize: 25 },
  });
  const invalid = await request.get("/api/v1/demo/items?sortBy=unknown");
  expect(invalid.status()).toBe(400);
  expect(await invalid.json()).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
});
