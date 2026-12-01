import { expect, test } from "./qa-test";
import { signInWithFixture } from "./development-identity";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
test("isolates order navigation by current permission and application area", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const scenarios = [
    { account: "Admin A", manage: true, sales: false, customer: false },
    { account: "Admin", manage: true, sales: true, customer: false },
    { account: "Seller A", manage: false, sales: true, customer: false },
    { account: "Accountant", manage: false, sales: false, customer: false },
    { account: "Customer A", manage: false, sales: false, customer: true },
  ];
  for (const { account, manage, sales, customer } of scenarios) {
    const page = await browser.newPage();
    try {
      await signInWithFixture(page, account);
      const nav = page.getByRole("navigation", { name: "Staff", exact: true });
      await expect(nav.getByRole("link", { name: "Manage Orders", exact: true })).toHaveCount(
        Number(manage),
      );
      await expect(nav.getByRole("link", { name: "My Sales", exact: true })).toHaveCount(
        Number(sales),
      );
      await expect(page.getByRole("heading", { name: "My Orders", exact: true })).toHaveCount(
        Number(customer),
      );
      await expect(page.getByRole("link", { name: "Sales Records", exact: true })).toHaveCount(0);
    } finally {
      await page.close();
    }
  }
});
