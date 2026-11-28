import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

export default async function CustomerDashboard() {
  const { locale } = await getPreferences();
  const labels = getMessages(locale);

  return (
    <section>
      <h1 className="text-4xl font-semibold">{labels.customer}</h1>
      <p className="mt-3 text-muted-foreground">{labels.customerDescription}</p>
      <Link href="/auth/login" className={buttonStyles("primary", "mt-6")}>
        {labels.signIn}
      </Link>
    </section>
  );
}
