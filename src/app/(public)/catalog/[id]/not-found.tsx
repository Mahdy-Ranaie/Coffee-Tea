import Link from "next/link";
import { getCatalogMessages } from "@/features/catalog/messages";
import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

/** Offers the same recovery path for every unavailable Product without disclosing its state. */
export default async function ProductUnavailable() {
  const { locale } = await getPreferences();
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">{getCatalogMessages(locale).unavailable}</h1>
      <Link href="/catalog" className="text-primary underline">
        {getMessages(locale).catalog}
      </Link>
    </div>
  );
}
