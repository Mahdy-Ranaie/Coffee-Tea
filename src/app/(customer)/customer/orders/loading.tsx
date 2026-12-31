import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

/** Announces pending customer history navigation. */
export default async function Loading() {
  const { locale } = await getPreferences();
  return <p role="status">{getMessages(locale).grid.loading}</p>;
}
