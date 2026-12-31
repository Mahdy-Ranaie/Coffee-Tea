import { getMessages } from "@/lib/messages";
import { getPreferences } from "@/server/composition/preferences";

/** Announces the pending public detail request in the visitor's language. */
export default async function Loading() {
  const { locale } = await getPreferences();
  return <p role="status">{getMessages(locale).grid.loading}</p>;
}
