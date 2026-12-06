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

/** Enables title reads after the additive migration is authorized and verified on this target. */
export function localizedTitleReadsEnabled() {
  return process.env.PRODUCT_FLOW_MULTILINGUAL_TITLES === "1";
}

/** Allows role title editing only when both the read schema and guarded writes are enabled. */
export function localizedRoleWritesEnabled() {
  return localizedTitleReadsEnabled() && process.env.PRODUCT_FLOW_MULTILINGUAL_ROLE_WRITES === "1";
}

/** Returns the request locale only when localized SQL reads are allowed. */
export async function getLocalizedTitleLocale() {
  return localizedTitleReadsEnabled() ? (await getPreferences()).locale : undefined;
}

/** Resolves one catalog audience's independent browser preferences before rendering. */
export async function getCatalogPreferences(audience: CatalogAudience) {
  return resolveCatalogPreferences(
    audience,
    (await cookies()).get(catalogPreferenceCookie(audience))?.value,
  );
}
