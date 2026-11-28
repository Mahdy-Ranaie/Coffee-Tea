import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

export default async function Catalog() {
  const { locale } = await getPreferences();
  const labels = getMessages(locale);

  return (
    <section>
      <h1 className="text-4xl font-semibold">{labels.catalog}</h1>
      <p className="mt-3 text-muted-foreground">{labels.catalogDescription}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/customer/dashboard" className={buttonStyles()}>
          {labels.customer}
        </Link>
        <Link href="/demo" className={buttonStyles("outline")}>
          {labels.demo}
        </Link>
      </div>
    </section>
  );
}
