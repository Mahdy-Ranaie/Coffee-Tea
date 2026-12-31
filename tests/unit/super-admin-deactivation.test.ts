import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { AccountDetailForm } from "@/features/provisioning/admin-forms";
import { getProvisioningLabels } from "@/features/provisioning/messages";

vi.mock("@/features/provisioning/account-change", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/provisioning/account-change")>()),
  useAccountChange: () => ({ review: vi.fn(), feedback: "", dialog: null }),
}));

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const props: ComponentProps<typeof AccountDetailForm> = {
  account: {
    id: 1001,
    label: "Synthetic Staff",
    status: AccountStatus.ACTIVE,
    classification: AccountType.STAFF,
    roles: ["Admin"],
    isSuperAdmin: true,
  },
  locale: "en",
  timeZone: "UTC",
  actions: ["account.deactivate"],
  renewable: false,
};

it.each(["en", "fa", "ar"] as const)(
  "explains protected deactivation in %s and links only to authorized flag management",
  (locale) => {
    const labels = getProvisioningLabels(locale);
    const restricted = renderToStaticMarkup(createElement(AccountDetailForm, { ...props, locale }));
    expect(restricted).toContain(labels.superAdminDeactivationProtected);
    expect(restricted).not.toContain('href="/staff/settings/assignments"');
    expect(restricted).not.toContain(labels.deactivate);
    const authorized = renderToStaticMarkup(
      createElement(AccountDetailForm, { ...props, locale, canOpenSuperAdminAssignments: true }),
    );
    expect(authorized).toContain('href="/staff/settings/assignments"');
    expect(authorized).toContain(labels.superAdminDeactivationSteps);
    expect(authorized).not.toContain(labels.deactivate);
  },
);

it("keeps ordinary deactivation available and keeps lifecycle guidance out of a read-only view", () => {
  const labels = getProvisioningLabels("en");
  const normal = renderToStaticMarkup(
    createElement(AccountDetailForm, {
      ...props,
      account: { ...props.account, isSuperAdmin: false },
    }),
  );
  const readOnly = renderToStaticMarkup(
    createElement(AccountDetailForm, { ...props, actions: [] }),
  );
  expect(normal).toContain(labels.deactivate);
  expect(normal).not.toContain(labels.superAdminDeactivationProtected);
  expect(readOnly).not.toContain(labels.superAdminDeactivationProtected);
});
