import { expect, test } from "@playwright/test";
import { signInWithFixture } from "./development-identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("authorized preview creates a bilingual unit and a scoped exact product price", async ({
  page,
}) => {
  await signInWithFixture(page, "Admin");
  const group = page.getByRole("button", { name: "Catalog Management" });
  await group.click();
  await page.getByRole("link", { name: "Units", exact: true }).click();
  await expect(page.getByRole("cell", { name: "gram", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const unitForm = page
    .locator("form")
    .filter({ has: page.getByRole("textbox", { name: /Code/ }) });
  await unitForm.getByRole("textbox", { name: /Code/ }).fill("TEST-U");
  await unitForm.getByRole("textbox", { name: /Label/ }).fill("Test Unit");
  await unitForm.getByRole("textbox", { name: /English title/ }).fill("Preview Unit");
  await unitForm.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("cell", { name: "TEST-U", exact: true })).toBeVisible();

  await group.click();
  await page.getByRole("link", { name: "Product Prices", exact: true }).click();
  await expect(page.getByRole("cell", { name: "12,000", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const priceForm = page
    .locator("form")
    .filter({ has: page.getByRole("textbox", { name: /Amount/ }) });
  await priceForm.getByRole("combobox", { name: /Variants/ }).selectOption("1");
  await priceForm.getByRole("combobox", { name: /^Selling unit/ }).selectOption("1");
  await priceForm.getByRole("combobox", { name: /^Price list/ }).selectOption("2");
  await priceForm.getByRole("textbox", { name: /Amount/ }).fill("9223372036854775807");
  await priceForm.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Create", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "9,223,372,036,854,775,807", exact: true }),
  ).toBeVisible();
});
