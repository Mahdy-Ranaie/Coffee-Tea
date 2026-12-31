import { expect, test, type Page } from "@playwright/test";
import { developmentURL, signInWithFixture } from "./development-identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const catalog = developmentURL + "/staff/catalog/";

/** Confirms one preview operation using the shared confirmation dialog. */
async function confirm(page: Page, action: string) {
  await page.getByRole("alertdialog").getByRole("button", { name: action, exact: true }).click();
}

test("catalog navigation stays collapsed, is keyboard accessible and blocks unapproved staff access", async ({
  page,
  browser,
}) => {
  await signInWithFixture(page, "Admin");
  const nav = page.getByRole("navigation", { name: "Staff", exact: true });
  const group = nav.getByRole("button", { name: "Catalog Management" });
  const categories = nav.getByRole("link", { name: "Product Categories" });
  const height = await nav.evaluate((element) => element.getBoundingClientRect().height);
  await expect(categories).toBeHidden();
  await group.focus();
  await page.keyboard.press("Enter");
  await expect(categories).toBeVisible();
  await expect(nav.getByRole("link", { name: "Products", exact: true })).toBeVisible();
  expect(await nav.evaluate((element) => element.getBoundingClientRect().height)).toBe(height);
  await page.keyboard.press("Tab");
  await expect(categories).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(categories).toBeHidden();
  await expect(group).toBeFocused();
  await group.click();
  await page.locator("#main-content h1").first().click();
  await expect(categories).toBeHidden();
  await page.goto(catalog + "products?categoryId=1&categoryId=2");
  await expect(
    page.getByRole("alert").filter({ hasText: "Correct the highlighted values" }),
  ).toBeVisible();
  await expect(group).toHaveAttribute("data-active", "true");
  await page.setViewportSize({ width: 375, height: 740 });
  await page.context().addCookies([{ name: "pf-locale", value: "fa", url: developmentURL }]);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const rtlGroup = page.getByRole("button", { name: "مدیریت کاتالوگ" });
  await rtlGroup.click();
  const panelId = await rtlGroup.getAttribute("aria-controls");
  const panel = page
    .locator("[popover]:popover-open")
    .filter({ has: page.getByRole("link", { name: "محصولات", exact: true }) });
  await expect(panel).toHaveAttribute("id", panelId ?? "");
  const bounds = await panel.boundingBox();
  expect(bounds?.x).toBeGreaterThanOrEqual(0);
  expect((bounds?.x ?? 375) + (bounds?.width ?? 375)).toBeLessThanOrEqual(375);
  const seller = await browser.newPage();
  try {
    await signInWithFixture(seller, "Seller A");
    await expect(seller.getByRole("button", { name: "Catalog Management" })).toHaveCount(0);
  } finally {
    await seller.close();
  }
});

test("catalog preview creates a category and product, preserves variant identifiers", async ({
  page,
}) => {
  await signInWithFixture(page, "Admin");
  const nav = page.getByRole("navigation", { name: "Staff", exact: true });
  await nav.getByRole("button", { name: "Catalog Management" }).click();
  await nav.getByRole("link", { name: "Product Categories" }).click();
  await expect(page.getByRole("cell", { name: "herbal", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const category = page.getByRole("dialog");
  await category.getByRole("button", { name: "Create", exact: true }).click();
  await expect(category.getByRole("alert")).toContainText("1–60 lowercase letters");
  await category.getByLabel("Code", { exact: false }).fill("preview-category");
  await category.getByLabel("Label", { exact: false }).fill("Preview Category");
  await category.getByRole("button", { name: "Create", exact: true }).click();
  await confirm(page, "Create");
  await expect(page.getByText("preview-category", { exact: true })).toBeVisible();
  await nav.getByRole("button", { name: "Catalog Management" }).click();
  await nav.getByRole("link", { name: "Products", exact: true }).click();
  await page.getByRole("link", { name: "Create", exact: true }).click();
  await page.getByLabel("Name", { exact: false }).fill("Preview Espresso");
  await page
    .getByRole("combobox", { name: "Category", exact: false })
    .selectOption({ label: "preview category" });
  await page.getByLabel("English title", { exact: false }).fill("PREVIEW ESPRESSO");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await confirm(page, "Create");
  await expect(page.getByRole("cell", { name: "preview espresso", exact: true })).toBeVisible();
  await page.goto(catalog + "variants/1/edit");
  await expect(page.getByRole("textbox", { name: "SKU", exact: false })).toHaveValue("TEA-001");
  await expect(page.getByRole("textbox", { name: "SKU", exact: false })).not.toBeEditable();
  await expect(page.getByRole("textbox", { name: "Product", exact: false })).not.toBeEditable();
});
