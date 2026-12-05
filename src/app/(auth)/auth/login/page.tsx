import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { SignInForm } from "@/features/authentication/sign-in-form";
import { getMessages } from "@/lib/messages";
import { getCurrentIdentity, identityDashboard } from "@/server/authorization/identity";
import { hasDevelopmentAuthentication } from "@/server/composition/authentication";
import { getPreferences } from "@/server/composition/preferences";
import { authenticationCookies } from "@/server/authentication/cookies";
import { getApplicationAuthentication } from "@/server/composition/application-authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Renders credential sign-in and recovery for eligible loopback requests. */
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
    const credentialAuthentication = await getApplicationAuthentication(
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
