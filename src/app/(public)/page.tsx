import Link from "next/link";
import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

export default async function Home() {
  const { locale } = await getPreferences();
  const { customer, staff, landing } = getMessages(locale);
  const entries = [
    { href: "/catalog", label: customer, description: landing.customerDescription },
    { href: "/staff/dashboard", label: staff, description: landing.staffDescription },
  ];

  return (
    <section className="py-6 sm:py-16">
      <div aria-hidden="true" className="mb-8 h-1 w-14 rounded-full bg-gold" />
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
    </section>
  );
}
