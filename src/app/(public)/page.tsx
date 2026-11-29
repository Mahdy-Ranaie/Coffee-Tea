import Link from "next/link";
import { getMessages } from "@/lib/messages";
import { getCurrentIdentity } from "@/server/authorization/identity";
import { hasDevelopmentAuthentication } from "@/server/composition/authentication";
import { getPreferences } from "@/server/composition/preferences";

/** Renders localized customer and staff entry links with the shared theme tokens. */
export default async function Home() {
  const { locale } = await getPreferences();
  const { customer, staff, landing, chooseDevelopmentIdentity, switchUser } = getMessages(locale);
  // TODO: Fake Data - Replace with SQL Server persistence using Prisma.
  // TODO: Fake Data - Replace with real authentication and SQL Server.
  const development = await hasDevelopmentAuthentication();
  const identity = development ? await getCurrentIdentity() : null;
  const entries = [
    { href: "/catalog", label: customer, description: landing.customerDescription },
    { href: "/staff/dashboard", label: staff, description: landing.staffDescription },
  ];

  return (
    <section className="py-6 sm:py-16">
      <div aria-hidden="true" className="mb-8 h-1 w-14 rounded-full bg-primary" />
      <h1 className="max-w-3xl text-4xl leading-tight font-semibold tracking-tight sm:text-6xl">
        {landing.heading}
      </h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
        {landing.description}
      </p>
      <div className="mt-10 grid max-w-3xl gap-4 sm:grid-cols-2">
        {entries.map(({ href, label, description }) => (
          <Link
            key={href}
            href={href}
            className="entry-link rounded-xl border border-border bg-card px-6 py-5 hover:bg-muted"
          >
            <span className="block text-xl font-semibold">{label}</span>
            <span className="mt-2 block text-muted-foreground">{description}</span>
          </Link>
        ))}
      </div>
      {development && (
        <Link
          href={identity ? "/auth/login?switch=1" : "/auth/login"}
          prefetch={false}
          className="mt-6 inline-block font-semibold text-primary underline underline-offset-4"
        >
          {identity ? switchUser : chooseDevelopmentIdentity}
        </Link>
      )}
    </section>
  );
}
