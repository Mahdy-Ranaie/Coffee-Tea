import Link from "next/link";
import { getOrderMessages } from "@/features/orders/messages";
import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

/** Gives hidden and missing orders the same recovery path. */
export default async function UnavailableOrder() {
  const { locale } = await getPreferences();
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">{getOrderMessages(locale).unavailable}</h1>
      <Link href="/customer/orders" className="text-primary underline">
        {getMessages(locale).recentCustomerOrders}
      </Link>
    </div>
  );
}
