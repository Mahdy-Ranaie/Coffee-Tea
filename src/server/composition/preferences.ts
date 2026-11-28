import "server-only";

import { cookies } from "next/headers";
import { locales, preferenceCookies, resolvePreference, themes } from "@/lib/preferences";

export async function getPreferences() {
  const jar = await cookies();
  return {
    locale: resolvePreference(locales, jar.get(preferenceCookies.locale)?.value),
    theme: resolvePreference(themes, jar.get(preferenceCookies.theme)?.value),
  };
}
