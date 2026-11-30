"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { AccountAdminRow } from "@/application/dto/provisioning";
import type { ProvisioningAdminAction } from "@/application/validation/provisioning";
import { Button } from "@/components/ui/button";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import type { Locale } from "@/lib/preferences";
import { useAccountChange } from "./account-change";
import { AccountGrid } from "./account-grid";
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
}: {
  locale: Locale;
  staff: boolean;
  customer: boolean;
  list: boolean;
}) {
  const labels = getProvisioningLabels(locale);
  const auth = getAuthenticationMessages(locale);
  const { review, feedback, dialog } = useAccountChange(labels, auth.pending);
  const [kind, setKind] = useState(staff ? AccountType.STAFF : AccountType.CUSTOMER);
  const [roleIds, setRoleIds] = useState<number[]>([]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = fields.get("name");
    const common = { name, mobile: fields.get("mobile") };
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
        className="grid max-w-2xl gap-4 rounded-lg border border-border bg-card p-4"
      >
        {staff && customer && (
          <label className="grid gap-1">
            {labels.classification}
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
        <label className="grid gap-1">
          {labels.name}
          <input name="name" className="control" required maxLength={100} />
        </label>
        <label className="grid gap-1">
          {auth.mobile}
          <input name="mobile" type="tel" className="control" dir="ltr" required maxLength={40} />
        </label>
        {kind === AccountType.CUSTOMER && (
          <label className="grid gap-1">
            {labels.existingCustomer}
            <input name="existingCustomerId" type="number" min={1} step={1} className="control" />
            <span className="text-sm text-muted-foreground">{labels.existingOptional}</span>
          </label>
        )}
        {kind === AccountType.STAFF && (
          <p className="text-sm">
            {labels.selected} {roleIds.length}
          </p>
        )}
        <Button type="submit" className="justify-self-start">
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
      <p role="status" className="empty:hidden">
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
}: {
  account: AccountAdminRow;
  locale: Locale;
  timeZone: string;
  actions: readonly ProvisioningAdminAction[];
  renewable: boolean;
}) {
  const labels = getProvisioningLabels(locale);
  const { review, feedback, dialog } = useAccountChange(
    labels,
    getAuthenticationMessages(locale).pending,
  );
  const can = (action: ProvisioningAdminAction) => actions.includes(action);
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
          <dd>{labels[account.status]}</dd>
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
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const name = new FormData(event.currentTarget).get("name");
            review(
              "account.update",
              { id: account.id, name },
              labels.update,
              account.label,
              submitter(event),
            );
          }}
        >
          <label className="grid gap-1">
            {labels.name}
            <input
              name="name"
              className="control"
              required
              maxLength={100}
              defaultValue={account.label}
            />
          </label>
          <Button type="submit">{labels.update}</Button>
        </form>
      )}
      <div className="flex flex-wrap gap-2">
        {can("account.deactivate") &&
          account.status !== AccountStatus.INACTIVE &&
          !account.isSuperAdmin && (
            <Button
              variant="outline"
              onClick={(event) =>
                review(
                  "account.deactivate",
                  { id: account.id },
                  labels.deactivate,
                  account.label,
                  event.currentTarget,
                )
              }
            >
              {labels.deactivate}
            </Button>
          )}
        {can("account.reactivate") && account.reactivationEligible && (
          <Button
            variant="outline"
            onClick={(event) =>
              review(
                "account.reactivate",
                { id: account.id },
                labels.reactivate,
                account.label,
                event.currentTarget,
              )
            }
          >
            {labels.reactivate}
          </Button>
        )}
        {can("account.renewInvitation") && renewable && (
          <Button
            variant="outline"
            onClick={(event) =>
              review(
                "account.renewInvitation",
                { id: account.id },
                labels.renew,
                account.label,
                event.currentTarget,
              )
            }
          >
            {labels.renew}
          </Button>
        )}
      </div>
      <p role="status" className="empty:hidden">
        {feedback}
      </p>
      {dialog}
    </section>
  );
}
