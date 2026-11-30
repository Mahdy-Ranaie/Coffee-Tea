import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { Button } from "@/components/ui/button";
import { getAuthenticationMessages } from "@/features/authentication/messages";
import { SignInForm } from "@/features/authentication/sign-in-form";
import { getMessages } from "@/lib/messages";
import { getCurrentIdentity, identityDashboard } from "@/server/authorization/identity";
import {
  getDevelopmentIdentities,
  hasDevelopmentAuthentication,
} from "@/server/composition/authentication";
import { getPreferences } from "@/server/composition/preferences";
import { authenticationCookies } from "@/server/authentication/cookies";
import { getCredentialAuthentication } from "@/server/composition/session-authentication";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Renders permitted sign-in flows and the existing loopback identity selector. */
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
    const choices = await getDevelopmentIdentities();
    const credentialAuthentication = await getCredentialAuthentication(
      (await headers()).get("host"),
    );
    const renew =
      !identity &&
      params.switch !== "1" &&
      Boolean((await cookies()).get(authenticationCookies.refresh)?.value);
    return (
      <section>
        <h1 className="text-3xl font-semibold sm:text-4xl">
          {identity ? labels.switchUser : labels.chooseDevelopmentIdentity}
        </h1>
        {identity && (
          <p className="mt-3 text-muted-foreground">
            {labels.staffIdentity.replace("{name}", identity.user.name)}
          </p>
        )}
        <form
          action="/api/dev/session"
          method="post"
          className="mt-6 grid max-w-xl gap-3 sm:grid-cols-2"
        >
          {choices.map((user) => (
            <Button
              key={user.id}
              type="submit"
              variant="outline"
              name="identity"
              value={String(user.id)}
            >
              {user.name}
            </Button>
          ))}
        </form>
        {credentialAuthentication && (
          <SignInForm labels={getAuthenticationMessages(locale)} renew={renew} />
        )}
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
