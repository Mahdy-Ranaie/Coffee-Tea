import Link from "next/link";
import { AccountType } from "@/domain/entities/account";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";
import { readOwnProfile } from "@/server/composition/profile";
import { ownPasswordChangeEnabled } from "@/server/config/authentication";
import { getOwnPasswordChangeMessages } from "@/features/authentication/own-password-messages";
import { buttonStyles } from "@/components/ui/button";

/** Presents the current account's allowlisted, read-only profile. */
export default async function AccountProfile() {
  const profile = await readOwnProfile();
  const { locale } = await getPreferences();
  const labels = getMessages(locale);
  const staff = profile.accountType === AccountType.STAFF;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        className="text-sm underline underline-offset-4"
        href={staff ? "/staff/dashboard" : "/customer/dashboard"}
      >
        {staff ? labels.staffDashboard : labels.customerDashboard}
      </Link>
      <h1 className="text-3xl font-semibold">{labels.myProfile}</h1>
      {ownPasswordChangeEnabled() && (
        <Link className={buttonStyles("update")} href="/account/profile/password" prefetch={false}>
          {getOwnPasswordChangeMessages(locale).title}
        </Link>
      )}
      <dl className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">{labels.profileName}</dt>
          <dd>
            <bdi>{profile.name}</bdi>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{labels.verifiedMobile}</dt>
          <dd>
            {profile.verifiedMobile ? (
              <bdi dir="ltr">{profile.verifiedMobile}</bdi>
            ) : (
              labels.mobileNotVerified
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{labels.accountClassification}</dt>
          <dd>
            {resolveLocalizedTitle(
              locale,
              profile.classificationTitles ?? {},
              staff ? labels.staff : labels.customer,
            )}
          </dd>
        </div>
      </dl>
      {profile.customer && (
        <section aria-labelledby="customer-profile" className="space-y-3">
          <h2 id="customer-profile" className="text-xl font-semibold">
            {labels.customerProfile}
          </h2>
          <dl className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{labels.customerName}</dt>
              <dd>
                <bdi>{profile.customer.name}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{labels.customerCode}</dt>
              <dd>
                <bdi>{profile.customer.code}</bdi>
              </dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
