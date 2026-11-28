import { expect, test, type Page } from "@playwright/test";

const devUrl = "http://127.0.0.1:3101";
const localeCookie = { name: "pf-locale", value: "en", url: devUrl };

async function confirmAction(page: Page, button: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
test("creates, reviews and completes a persisted order and refreshes another session", async ({
  browser,
  page,
}) => {
  test.setTimeout(120_000);
  const routeReady = { timeout: 20_000 };
  await page.context().addCookies([localeCookie]);
  const administrator = await browser.newContext();
  try {
    await administrator.addCookies([localeCookie]);
    const adminPage = await administrator.newPage();
    await adminPage.goto(devUrl + "/staff/admin/orders");
    await expect(adminPage.getByRole("heading", { name: "Manage orders" })).toBeVisible();

    await page.goto(devUrl + "/staff/dashboard");
    await page.getByRole("link", { name: "Create Customer Order" }).click();
    await expect(page).toHaveURL(/\/staff\/orders\/create$/, routeReady);
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    await page.getByRole("button", { name: "Select C-1001" }).click();
    await expect(page.getByText("Credit limit exceeded", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add CF-HOUSE-M", exact: true }).click();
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
  } finally {
    await administrator.close();
  }
});

test("denies unauthenticated order API access in the production build", async ({ request }) => {
  const result = await request.get("/api/v1/staff/orders");
  expect(result.status()).toBe(401);
  expect(await result.json()).toMatchObject({ ok: false, error: { code: "UNAUTHENTICATED" } });
});
