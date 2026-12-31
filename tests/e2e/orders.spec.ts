import { expect, test } from "./qa-test";
import { type Page } from "@playwright/test";
import { developmentURL as devUrl, signInWithFixture } from "./development-identity";

async function confirmAction(page: Page, button: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("creates, reviews and completes a persisted order with manual cross-session refresh", async ({
  browser,
  page,
}) => {
  test.setTimeout(120_000);
  const routeReady = { timeout: 45_000 };
  const administrator = await browser.newContext();
  const otherSeller = await browser.newContext();
  const customer = await browser.newContext();
  const otherCustomer = await browser.newContext();
  try {
    const adminPage = await administrator.newPage();
    const otherSellerPage = await otherSeller.newPage();
    const customerPage = await customer.newPage();
    const otherCustomerPage = await otherCustomer.newPage();
    await Promise.all([
      signInWithFixture(adminPage, "Admin"),
      signInWithFixture(page, "Seller A"),
      signInWithFixture(otherSellerPage, "Seller B"),
      signInWithFixture(customerPage, "Customer A"),
      signInWithFixture(otherCustomerPage, "Customer B"),
    ]);
    await adminPage.goto(devUrl + "/staff/admin/orders");
    await expect(adminPage.getByRole("heading", { name: "Manage Orders" })).toBeVisible();

    await page.getByRole("link", { name: "Create Customer Order" }).click();
    await expect(page).toHaveURL(/\/staff\/orders\/create$/, routeReady);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    const customerRow = page.getByRole("row").filter({ hasText: "C-1001" });
    await customerRow.getByRole("button", { name: "Actions · C-1001" }).click();
    await customerRow.getByRole("button", { name: "Select", exact: true }).click();
    await expect(page.getByText("Credit limit exceeded", { exact: true })).toBeVisible();
    await page.getByRole("combobox", { name: "Layout", exact: true }).selectOption("data-grid");
    const productRow = page.getByRole("row").filter({ hasText: "CF-HOUSE-M" });
    await productRow.getByRole("button", { name: "Actions · CF-HOUSE-M" }).click();
    await productRow.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByRole("textbox", { name: "Quantity", exact: true }).fill("1.25");
    await page.getByRole("button", { name: "Calculate order total" }).click();
    await expect(page.getByText("IRR", { exact: false }).last()).toBeVisible();

    let creates = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/staff/orders")
        creates++;
    });
    const save = page.getByRole("button", { name: "Save draft", exact: true });
    await save.click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Back", exact: true }).click();
    expect(creates).toBe(0);
    await expect(page.getByRole("textbox", { name: "Quantity", exact: true })).toHaveValue("1.25");
    await save.click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Save draft", exact: true })
      .click();
    await expect(page).toHaveURL(/\/staff\/orders\/[0-9a-f-]+$/, routeReady);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
    const number = await page.getByRole("heading", { level: 1 }).innerText();
    const detailPath = new URL(page.url()).pathname;
    const otherSellerRead = await otherSellerPage.request.get(
      devUrl + detailPath.replace("/staff/", "/api/v1/staff/"),
    );
    expect(otherSellerRead.status()).toBe(404);
    await customerPage.reload();
    await expect(customerPage.getByText(number, { exact: true })).toHaveCount(0);
    await expect(adminPage.getByRole("link", { name: number, exact: true })).toHaveCount(0);
    await adminPage.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(adminPage.getByRole("link", { name: number, exact: true })).toBeVisible();
    await expect(page.locator('[aria-current="step"]')).toHaveText("Draft");

    await page.getByRole("link", { name: "Edit draft", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Quantity", exact: true })).toHaveValue("1.25");
    await page.getByRole("textbox", { name: "Quantity", exact: true }).fill("1.5");
    await page.getByRole("button", { name: "Calculate order total" }).click();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Save draft", exact: true })
      .click();
    await expect(page).toHaveURL(/\/staff\/orders\/[0-9a-f-]+$/, routeReady);
    await expect(page.getByText("Revision 2", { exact: false })).toBeVisible();

    await page
      .getByRole("textbox", { name: "Reason or notes" })
      .fill("Customer reviewed the draft externally.");
    await confirmAction(page, "Record customer acceptance");
    await confirmAction(page, "Submit for approval");
    await expect(page.locator('[aria-current="step"]')).toHaveText("Pending");

    await adminPage.getByRole("link", { name: number, exact: true }).click();
    await confirmAction(adminPage, "Confirm order");
    await confirmAction(adminPage, "Start processing");
    await confirmAction(adminPage, "Mark ready");
    await adminPage.getByRole("textbox", { name: "Final offer", exact: true }).fill("5");
    await confirmAction(adminPage, "Complete order");
    await expect(adminPage.locator('[aria-current="step"]')).toHaveText("Completed");
    const href = await adminPage
      .getByRole("link", { name: "Download final invoice (JSON)" })
      .getAttribute("href");
    expect(href).toBeTruthy();
    const invoice = await adminPage.request.get(devUrl + href);
    expect(invoice.status()).toBe(200);
    expect(await invoice.json()).toMatchObject({
      kind: "final",
      orderNumber: number,
      finalOffer: { value: "5" },
      revision: { revision: 2 },
    });
    expect(creates).toBe(1);
    await Promise.all([customerPage.reload(), otherCustomerPage.reload()]);
    await expect(customerPage.getByText(number, { exact: true })).toBeVisible();
    await expect(customerPage.getByText("Credit limit exceeded")).toHaveCount(0);
    await expect(otherCustomerPage.getByText(number, { exact: true })).toHaveCount(0);
  } finally {
    await Promise.all([
      administrator.close(),
      otherSeller.close(),
      customer.close(),
      otherCustomer.close(),
    ]);
  }
});

test("denies unauthenticated order API access in the production build", async ({ request }) => {
  const result = await request.get("/api/v1/staff/orders");
  expect(result.status()).toBe(401);
  expect(await result.json()).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
});
