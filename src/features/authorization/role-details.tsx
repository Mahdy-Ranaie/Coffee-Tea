import Link from "next/link";
import type { SelectedRoleDetails } from "@/application/dto/authorization";
import type { Locale } from "@/lib/preferences";
import { getAuthorizationLabels } from "./messages";

/** Safe states for a read-only role selection resolved by the server. */
export type RoleDetailsResult =
  SelectedRoleDetails | "invalidRole" | "missingRole" | "roleUnavailable" | "roleForbidden";

/** Shows the selected role and only the assignment counts visible to the current identity. */
export function RoleDetails({
  result,
  locale,
  canListRoles,
}: {
  result: RoleDetailsResult;
  locale: Locale;
  canListRoles: boolean;
}) {
  const labels = getAuthorizationLabels(locale);
  const number = new Intl.NumberFormat(locale);
  const count = (value: number | null) =>
    value === null ? labels.countRestricted : number.format(value);
  return (
    <section
      aria-label={labels.roleDetails}
      className="space-y-3 rounded-lg border border-border bg-card p-4"
    >
      <h2 className="text-lg font-semibold">{labels.roleDetails}</h2>
      {typeof result === "string" ? (
        <div className="space-y-2">
          <p role="status">{labels[result]}</p>
          {canListRoles && (
            <Link className="text-primary underline" href="/staff/settings/roles">
              {labels.roles}
            </Link>
          )}
        </div>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [labels.roleId, <bdi key="id">{number.format(Number(result.role.id))}</bdi>],
            [labels.code, <bdi key="code">{result.role.code}</bdi>],
            [labels.label, <bdi key="label">{result.role.displayLabel ?? result.role.label}</bdi>],
            [
              labels.titleFa,
              <bdi key="fa" lang="fa" dir="rtl">
                {result.role.roleTitles?.titleFa || "—"}
              </bdi>,
            ],
            [
              labels.titleEn,
              <bdi key="en" lang="en" dir="ltr">
                {result.role.roleTitles?.titleEn || "—"}
              </bdi>,
            ],
            [
              labels.classification,
              result.role.classificationTitle ??
                (result.role.classification === "STAFF"
                  ? labels.staff
                  : result.role.classification === "CUSTOMER"
                    ? labels.customer
                    : "—"),
            ],
            [labels.status, result.role.isActive ? labels.active : labels.inactive],
            [labels.assignedPermissions, count(result.permissionCount)],
            [labels.assignedAccounts, count(result.accountCount)],
            [
              labels.description,
              <bdi key="description" className="whitespace-pre-wrap">
                {result.role.description || "—"}
              </bdi>,
            ],
          ].map(([label, value]) => (
            <div
              key={String(label)}
              className={label === labels.description ? "min-w-0 sm:col-span-full" : "min-w-0"}
            >
              <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
