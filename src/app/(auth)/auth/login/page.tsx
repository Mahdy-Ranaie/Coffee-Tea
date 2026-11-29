import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getMessages } from "@/lib/messages";
import { getCurrentIdentity, identityDashboard } from "@/server/authorization/identity";
import {
  getDevelopmentIdentities,
  hasDevelopmentAuthentication,
} from "@/server/composition/authentication";
import { getPreferences } from "@/server/composition/preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
/** Displays the loopback-only selector or the planned sign-in shell. */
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
