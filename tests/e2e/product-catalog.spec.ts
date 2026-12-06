import { expect, test } from "./qa-test";
import { CatalogImageSize, CatalogViewType } from "../../src/lib/catalog-preferences";
import { developmentURL, signInWithFixture } from "./development-identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("changes all public layouts and image sizes without refetching or losing the current page", async ({
  page,
}) => {
  await page
    .context()
    .addCookies([{ name: "pf-locale", value: "en", url: "http://127.0.0.1:3100" }]);
  await page.setViewportSize({ width: 390, height: 850 });
  let requests = 0;
  let imageRequests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/v1/catalog") requests++;
    if (request.resourceType() === "image") imageRequests++;
  });
  await page.goto("/catalog");
  const results = page.getByRole("region", { name: "Product catalog" });
  const layout = page.getByRole("combobox", { name: "Layout", exact: true });
  const size = page.getByRole("combobox", { name: "Image size", exact: true });
  await expect(results.getByRole("table")).toBeVisible();
  await page.getByRole("combobox", { name: "Sort by", exact: true }).selectOption("sku");
  await page.getByRole("combobox", { name: "Sort direction" }).selectOption("desc");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(results.getByText("CF-HOUSE-D", { exact: true })).toBeVisible();
  const initialRequests = requests;
  for (const option of Object.values(CatalogViewType)) {
    await layout.selectOption(option);
    if (option === CatalogViewType.DataGrid) await expect(results.getByRole("table")).toBeVisible();
    else await expect(results.locator(`[data-catalog-layout="${option}"]`)).toBeVisible();
    await expect(page.getByText("Page 2 of 2")).toBeVisible();
    await expect(results.getByText("CF-HOUSE-D", { exact: true })).toBeVisible();
  }
  for (const option of Object.values(CatalogImageSize)) {
    await size.selectOption(option);
    const placeholders = results.locator("[data-product-image-placeholder]");
    await expect(results.locator("img")).toHaveCount(0);
    if (option === "hidden") {
      await expect(placeholders).toHaveCount(0);
    } else {
      await expect(placeholders.first()).toBeVisible();
    }
  }
  expect(imageRequests).toBe(0);
  expect(requests).toBe(initialRequests);
  await page.getByText("Catalog preferences", { exact: true }).click();
  await page.getByRole("combobox", { name: "Aspect ratio" }).selectOption("portrait");
  await page.getByRole("combobox", { name: "Image fit" }).selectOption("contain");
  await page.getByRole("combobox", { name: "Density" }).selectOption("compact");
  await page.getByRole("combobox", { name: "Grid columns" }).selectOption("2");
  await page.getByRole("checkbox", { name: "Description" }).uncheck();
  await size.selectOption("hidden");
  const requestsBeforeHiddenReload = imageRequests;
  await page.reload();
  await expect(layout).toHaveValue("showcase");
  await expect(size).toHaveValue("hidden");
  await expect(results.locator("img")).toHaveCount(0);
  await expect(results.getByText("House Coffee").first()).toBeVisible();
  expect(imageRequests).toBe(requestsBeforeHiddenReload);
  await expect(page.getByRole("combobox", { name: "Sort direction" })).toHaveValue("desc");
  await page.getByText("Catalog preferences", { exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Aspect ratio" })).toHaveValue("portrait");
  await expect(page.getByRole("combobox", { name: "Image fit" })).toHaveValue("contain");
  await expect(page.getByRole("combobox", { name: "Density" })).toHaveValue("compact");
  await expect(page.getByRole("combobox", { name: "Grid columns" })).toHaveValue("2");
  await expect(page.getByRole("checkbox", { name: "Description" })).not.toBeChecked();
  await page.getByRole("combobox", { name: "Language" }).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  expect(await page.locator("html").evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(390);
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("falls back to the placeholder if a registered local image cannot load", async ({ page }) => {
  await page.route("**/api/v1/catalog?*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.items[0].thumbnail = "/media/products/missing-test-image.webp";
    await route.fulfill({ response, json });
  });
  await page.route("**/_next/image?*", (route) => route.fulfill({ status: 404 }));
  const missingImage = page.waitForResponse(
    (response) => response.url().includes("missing-test-image.webp") && response.status() === 404,
  );
  await page.goto("/catalog");
  const firstRow = page
    .getByRole("region", { name: "کاتالوگ محصولات" })
    .getByRole("row")
    .filter({ hasText: "House Coffee" })
    .first();
  await expect(firstRow).toBeVisible();
  await firstRow.evaluate((row) => row.scrollIntoView({ block: "center" }));
  await missingImage;
  await expect(firstRow.locator("[data-product-image-placeholder]")).toBeVisible();
  await expect(firstRow.locator("img")).toHaveCount(0);
});

test("validates public query limits and denies staff catalog access in production", async ({
  request,
}) => {
  const denied = await request.get("/api/v1/staff/catalog?customerId=1&mode=presentation");
  expect(denied.status()).toBe(401);
  const stockSort = await request.get("/api/v1/catalog?sortBy=stock");
  expect(stockSort.status()).toBe(403);
  const invalid = await request.get("/api/v1/catalog?filter.minPrice=20&filter.maxPrice=10");
  expect(invalid.status()).toBe(400);
  const barcode = await request.get("/api/v1/catalog?search=62000000100");
  expect((await barcode.json()).data.items.map(({ sku }: { sku: string }) => sku)).toEqual([
    "CF-HOUSE-M",
  ]);
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("keeps the seller identity and draft while presenting a server-safe catalog", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signInWithFixture(page, "Seller A");
  await page.goto(developmentURL + "/staff/orders/create");
  const customer = page.getByRole("row").filter({ hasText: "C-1001" });
  await customer.getByRole("button", { name: "Actions · C-1001" }).click();
  await customer.getByRole("button", { name: "Select", exact: true }).click();
  const catalog = page.getByRole("region", { name: "Product catalog" });
  await page.getByRole("combobox", { name: "Layout", exact: true }).selectOption("quick-sell");
  const item = catalog.getByRole("listitem").filter({ hasText: "CF-HOUSE-M" });
  await item.getByRole("spinbutton", { name: "Quantity" }).fill("1.25");
  await item.getByRole("button", { name: "Add CF-HOUSE-M" }).click();
  await page.getByRole("combobox", { name: "Layout", exact: true }).selectOption("list");
  await expect(page.getByRole("textbox", { name: "Quantity", exact: true })).toHaveValue("1.25");
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Customer presentation" }).click();
  const presentation = await popupPromise;
  await expect(presentation.getByRole("heading", { name: "Customer presentation" })).toBeVisible();
  await expect(
    presentation.getByText("A house blend for espresso or filter brewing.").first(),
  ).toBeVisible();
  await expect(presentation.getByText("Allocated stock")).toHaveCount(0);
  await expect(presentation.getByText("Credit limit exceeded")).toHaveCount(0);
  const endpoint = developmentURL + "/api/v1/staff/catalog";
  const response = await presentation.request.get(
    endpoint + "?customerId=1&mode=presentation&search=CF-HOUSE-M",
  );
  expect(response.status()).toBe(200);
  const row = (await response.json()).data.items[0];
  expect(row).toMatchObject({ sku: "CF-HOUSE-M", available: true });
  for (const key of [
    "allocatedMilli",
    "costPerBaseUnit",
    "profit",
    "supplier",
    "notes",
    "baseUnit",
  ]) {
    expect(row).not.toHaveProperty(key);
  }
  expect(
    (
      await presentation.request.get(endpoint + "?customerId=1&mode=presentation&sortBy=stock")
    ).status(),
  ).toBe(403);
  await presentation.close();
  await expect(page.getByRole("textbox", { name: "Quantity", exact: true })).toHaveValue("1.25");
  expect((await page.request.get(endpoint + "?customerId=1&mode=selection")).status()).toBe(200);
});
