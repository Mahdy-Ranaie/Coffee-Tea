import { redirect } from "next/navigation";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { SignInForm } from "@/features/authentication/sign-in-form";
import { getProvisioningLabels } from "@/features/provisioning/messages";
import { getMessages } from "@/lib/messages";
import { getCurrentIdentity, identityDashboard } from "@/server/authorization/identity";
import { hasDevelopmentAuthentication } from "@/server/composition/authentication";
import { getPreferences } from "@/server/composition/preferences";
import { authenticationCookies } from "@/server/authentication/cookies";
import { getCredentialAuthentication } from "@/server/composition/session-authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Renders credential sign-in, registration and activation for eligible loopback requests. */
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ switch?: string }>;
}) {
  const [{ locale }, enabled, params] = await Promise.all([
    getPreferences(),
    hasDevelopmentAuthentication(),
    searchParams,
  ]);
  const labels = getMessages(locale);
  if (enabled) {
    const identity = await getCurrentIdentity();
    if (identity && params.switch !== "1") redirect(identityDashboard(identity.user));
    const credentialAuthentication = await getCredentialAuthentication(
      (await headers()).get("host"),
    );
    const renew =
      !identity &&
      params.switch !== "1" &&
      Boolean((await cookies()).get(authenticationCookies.refresh)?.value);
    if (credentialAuthentication)
      return (
        <section>
          {identity && (
            <p className="mt-3 text-muted-foreground">
              {labels.staffIdentity.replace("{name}", identity.user.name)}
            </p>
          )}
          <SignInForm labels={getAuthenticationMessages(locale)} renew={renew} />
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Link href="/auth/register" className="text-primary underline">
              {getProvisioningLabels(locale).registration}
            </Link>
            <Link href="/auth/activate" className="text-primary underline">
              {getProvisioningLabels(locale).activation}
            </Link>
          </div>
        </section>
      );
    return (
      <section>
        <h1 className="text-4xl font-semibold">{labels.signIn}</h1>
        <p className="mt-3 text-muted-foreground" role="status">
          {getAuthenticationMessages(locale).unavailable}
        </p>
      </section>
    );
  }

  return (
    <section>
      <h1 className="text-4xl font-semibold">{labels.signIn}</h1>
      <p className="mt-3 text-muted-foreground">{labels.signInDescription}</p>
    </section>
  );
}
