"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { AccountAdminRow } from "@/application/dto/provisioning";
import type { ProvisioningAdminAction } from "@/application/validation/provisioning";
import { Button } from "@/components/ui/button";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { UserStatus } from "@/domain/entities/status";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import type { Locale } from "@/lib/preferences";
import { accountActionVariants, useAccountChange } from "./account-change";
import { AccountGrid } from "./account-grid";
import { ContactEmailField } from "./contact-email-field";
import { RowActionMenu, type GridRowAction } from "@/components/data-grid/row-action-menu";
import { getProvisioningLabels } from "./messages";

/** Uses the invoking button to restore focus after a confirmed operation. */
function submitter(event: FormEvent<HTMLFormElement>) {
  const button = (event.nativeEvent as SubmitEvent).submitter;
  return button instanceof HTMLElement ? button : event.currentTarget;
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Creates pending staff or customer accounts using independently authorized options. */
export function ProvisionAccountForm({
  locale,
  staff,
  customer,
  list,
  extensionEnabled = false,
}: {
  locale: Locale;
  staff: boolean;
  customer: boolean;
  list: boolean;
  extensionEnabled?: boolean;
}) {
  const labels = getProvisioningLabels(locale);
  const auth = getAuthenticationMessages(locale);
  const { review, feedback, dialog, emailInvalid } = useAccountChange(labels, auth.pending);
  const [kind, setKind] = useState(staff ? AccountType.STAFF : AccountType.CUSTOMER);
  const [roleIds, setRoleIds] = useState<number[]>([]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = fields.get("name");
    const common = {
      name,
      mobile: fields.get("mobile"),
      ...(extensionEnabled ? { email: fields.get("email") } : {}),
    };
    const existing = fields.get("existingCustomerId");
    const input =
      kind === AccountType.STAFF
        ? { ...common, roleIds }
        : { ...common, ...(existing ? { existingCustomerId: Number(existing) } : {}) };
    review(
      kind === AccountType.STAFF ? "account.provisionStaff" : "account.provisionCustomer",
      input,
      labels.provision,
      String(name),
      submitter(event),
    );
  }
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold">{labels.provision}</h1>
      {list && (
        <Link className="text-primary underline" href="/staff/settings/accounts">
          {labels.accounts}
        </Link>
      )}
      <form
        method="post"
        onSubmit={submit}
        className="business-form grid max-w-2xl gap-4 rounded-lg border border-border bg-card p-4 sm:p-6"
      >
        {staff && customer && (
          <label className="business-field">
            <span className="business-field-label">{labels.classification}</span>
            <select
              className="control"
              value={kind}
              onChange={(event) => setKind(event.target.value as AccountType)}
            >
              <option value={AccountType.STAFF}>{labels.staff}</option>
              <option value={AccountType.CUSTOMER}>{labels.customer}</option>
            </select>
          </label>
        )}
        <label className="business-field">
          <span className="business-field-label">{labels.name}</span>
          <input name="name" className="control" required maxLength={100} />
        </label>
        <label className="business-field">
          <span className="business-field-label">{auth.mobile}</span>
          <input name="mobile" type="tel" className="control" dir="ltr" required maxLength={40} />
        </label>
        {extensionEnabled && <ContactEmailField labels={labels} invalid={emailInvalid} />}
        {kind === AccountType.CUSTOMER && (
          <label className="business-field">
            <span id="provision-customer-id-label" className="business-field-label">
              {labels.existingCustomer}
            </span>
            <input
              name="existingCustomerId"
              type="number"
              min={1}
              step={1}
              className="control"
              aria-labelledby="provision-customer-id-label"
              aria-describedby="provision-customer-id-help"
            />
            <span id="provision-customer-id-help" className="text-sm text-muted-foreground">
              {labels.existingOptional}
            </span>
          </label>
        )}
        {kind === AccountType.STAFF && (
          <p className="text-sm">
            {labels.selected} {roleIds.length}
          </p>
        )}
        <Button type="submit" variant="positive" className="justify-self-start">
          {labels.review}
        </Button>
      </form>
      {kind === AccountType.STAFF && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">{labels.staffRoles}</h2>
          <AccountGrid
            locale={locale}
            selection={{
              includes: (id) => roleIds.includes(id),
              toggle: (id) =>
                setRoleIds((current) =>
                  current.includes(id)
                    ? current.filter((roleId) => roleId !== id)
                    : [...current, id],
                ),
            }}
          />
        </section>
      )}
      <p role="status" className={feedback ? undefined : "sr-only"}>
        {feedback}
      </p>
      {feedback === labels.saved && (
        <p className="text-muted-foreground">{labels.inviteInstructions}</p>
      )}
      {dialog}
    </section>
  );
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Inspects account status and applies limited metadata, invitation and lifecycle changes. */
export function AccountDetailForm({
  account,
  locale,
  timeZone,
  actions,
  renewable,
  extensionEnabled = false,
  assistedActionVisible = false,
  canOpenSuperAdminAssignments = false,
}: {
  account: AccountAdminRow;
  locale: Locale;
  timeZone: string;
  actions: readonly ProvisioningAdminAction[];
  renewable: boolean;
  extensionEnabled?: boolean;
  assistedActionVisible?: boolean;
  canOpenSuperAdminAssignments?: boolean;
}) {
  const labels = getProvisioningLabels(locale);
  const { review, feedback, dialog, emailInvalid } = useAccountChange(
    labels,
    getAuthenticationMessages(locale).pending,
  );
  const can = (action: ProvisioningAdminAction) => actions.includes(action);
  const protectedDeactivation =
    can("account.deactivate") && account.status !== AccountStatus.INACTIVE && account.isSuperAdmin;
  const lifecycleActions: GridRowAction[] = [];
  function offer(action: ProvisioningAdminAction, label: string, eligible: boolean) {
    if (eligible && can(action))
      lifecycleActions.push({
        id: action,
        label,
        variant: accountActionVariants[action],
        onSelect: (trigger) => review(action, { id: account.id }, label, account.label, trigger),
      });
  }
  offer(
    "account.deactivate",
    labels.deactivate,
    account.status !== AccountStatus.INACTIVE && !account.isSuperAdmin,
  );
  offer("account.reactivate", labels.reactivate, account.reactivationEligible === true);
  offer("account.renewInvitation", labels.renew, renewable);
  offer(
    "account.restorePendingActivation",
    labels.restore,
    extensionEnabled &&
      account.restoreEligible === true &&
      can(
        account.classification === AccountType.STAFF
          ? "account.provisionStaff"
          : "account.provisionCustomer",
      ),
  );
  if (assistedActionVisible)
    lifecycleActions.push({
      id: "account.authorizeAssistedActivation",
      label: labels.assisted,
      variant: accountActionVariants["account.authorizeAssistedActivation"],
      disabled: true,
      reason: labels.assistedBlocked,
    });
  const date = new Intl.DateTimeFormat(locale, {
    calendar: "persian",
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <section className="space-y-5">
      <Link className="text-primary underline" href="/staff/settings/accounts">
        {labels.accounts}
      </Link>
      <h1 className="text-3xl font-semibold">{account.label}</h1>
      <dl className="flex flex-wrap gap-6 rounded-lg border border-border bg-card p-4">
        <div>
          <dt>{labels.id}</dt>
          <dd>{account.id}</dd>
        </div>
        <div>
          <dt>{labels.classification}</dt>
          <dd>{account.classification === AccountType.STAFF ? labels.staff : labels.customer}</dd>
        </div>
        <div>
          <dt>{labels.status}</dt>
          <dd>{labels[UserStatus[account.status].localizationKey]}</dd>
        </div>
        <div>
          <dt>{labels.roles}</dt>
          <dd>{account.roles.join(", ") || "—"}</dd>
        </div>
        {account.invitationExpiresAt && (
          <div>
            <dt>{labels.invitation}</dt>
            <dd>{date.format(new Date(account.invitationExpiresAt))}</dd>
          </div>
        )}
      </dl>
      {can("account.update") && (
        <form
          method="post"
          className="business-form grid max-w-2xl items-start gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const name = fields.get("name");
            review(
              "account.update",
              { id: account.id, name, ...(extensionEnabled ? { email: fields.get("email") } : {}) },
              extensionEnabled ? labels.updateDetails : labels.update,
              account.label,
              submitter(event),
            );
          }}
        >
          <label className="business-field">
            <span className="business-field-label">{labels.name}</span>
            <input
              name="name"
              className="control"
              required
              maxLength={100}
              defaultValue={account.label}
            />
          </label>
          {extensionEnabled && (
            <ContactEmailField labels={labels} email={account.email} invalid={emailInvalid} />
          )}
          <Button
            type="submit"
            className="justify-self-start sm:col-span-2"
            variant={accountActionVariants["account.update"]}
          >
            {extensionEnabled ? labels.updateDetails : labels.update}
          </Button>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <RowActionMenu label={labels.lifecycleActions} actions={lifecycleActions} />
      </div>
      {protectedDeactivation && (
        <div className="space-y-2 rounded-lg border border-warning bg-card p-4 text-sm">
          <p className="font-medium text-warning">{labels.superAdminDeactivationProtected}</p>
          {canOpenSuperAdminAssignments && (
            <p>
              <Link className="text-primary underline" href="/staff/settings/assignments">
                {labels.openAssignments}
              </Link>{" "}
              {labels.superAdminDeactivationSteps}
            </p>
          )}
        </div>
      )}
      <p role="status" className={feedback ? undefined : "sr-only"}>
        {feedback}
      </p>
      {dialog}
    </section>
  );
}
