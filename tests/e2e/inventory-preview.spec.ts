import { expect, test } from "@playwright/test";
import { signInWithFixture } from "./development-identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("catalog inventory exposes allocation and movement reads without transfer controls", async ({
  page,
}) => {
  await signInWithFixture(page, "Admin");
  const catalog = page.getByRole("button", { name: "Catalog Management" });
  await catalog.click();
  await page.getByRole("link", { name: "Suppliers", exact: true }).click();
  await expect(page.getByRole("cell", { name: "PREVIEW-TEA", exact: true })).toBeVisible();
  await catalog.click();
  await page.getByRole("link", { name: "Inventory", exact: true }).click();
  await expect(page.getByRole("cell", { name: "TEA-001-A", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Transfer", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Seller Allocations", exact: true }).click();
  await expect(page.getByRole("button", { name: "Transfer", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Movement History", exact: true }).click();
  await expect(page.getByRole("cell", { name: "TEA-001-A", exact: true })).toBeVisible();
});
