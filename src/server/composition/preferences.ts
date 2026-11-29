/**
 * Provides request-scoped display and catalog preferences.
 * @module preferences
 */

import "server-only";

import { cookies } from "next/headers";
import {
  catalogPreferenceCookie,
  resolveCatalogPreferences,
  type CatalogAudience,
} from "@/lib/catalog-preferences";
import {
  locales,
  preferenceCookies,
  resolvePreference,
  themeColors,
  themes,
} from "@/lib/preferences";

/**
 * Reads allowlisted locale, display mode and content color from independent request cookies.
 * @serviceId interface-preferences
 */
export async function getPreferences() {
  const jar = await cookies();
  return {
    locale: resolvePreference(locales, jar.get(preferenceCookies.locale)?.value),
    theme: resolvePreference(themes, jar.get(preferenceCookies.theme)?.value),
    themeColor: resolvePreference(themeColors, jar.get(preferenceCookies.themeColor)?.value),
  };
}

/** Resolves one catalog audience's independent browser preferences before rendering. */
export async function getCatalogPreferences(audience: CatalogAudience) {
  return resolveCatalogPreferences(
    audience,
    (await cookies()).get(catalogPreferenceCookie(audience))?.value,
  );
}
