import type { Locale } from "./preferences";
import { normalizeBusinessText } from "./business-text.mjs";

/** Optional catalog or reference titles stored independently of stable identifiers. */
export type LocalizedTitles = { titleFa?: string | null; titleEn?: string | null };

/** An exact stored title snapshot. Both values are present, including explicit nulls. */
export type StoredLocalizedTitles = Required<LocalizedTitles>;

/** Field names and length shared by title inputs and their validation schemas. */
export const localizedTitleKeys = ["titleFa", "titleEn"] as const;
export const localizedTitleMaxLength = 160;

/** ECMAScript whitespace code points shared with the SQL Server title resolver. */
export const titleWhitespace =
  "\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";

/** Trims ECMAScript whitespace to distinguish an empty title from a display value. */
function nonemptyTitle(value?: string | null) {
  return value?.trim() || undefined;
}

/** Resolves a display title without changing the existing label or identifier. */
export function resolveLocalizedTitle(locale: Locale, titles: LocalizedTitles, fallback: string) {
  const fa = nonemptyTitle(titles.titleFa);
  const en = nonemptyTitle(titles.titleEn);
  return (locale === "fa" ? (fa ?? en) : (en ?? fa)) ?? fallback;
}

/** Folds Arabic forms of Yeh and Kaf into their Persian counterparts for title search. */
export function normalizeTitleSearch(value: string) {
  return normalizeBusinessText(value).replaceAll("\u064a", "\u06cc").replaceAll("\u0643", "\u06a9");
}

/** Normalizes new title values while preserving their character spelling. */
export function normalizeTitleInput(value: string | null) {
  return value === null ? null : normalizeBusinessText(value) || null;
}

/** Builds an independent title patch. Missing inputs and unchanged values are omitted. */
export function changedLocalizedTitles(
  read: (key: (typeof localizedTitleKeys)[number]) => string | undefined,
  stored?: StoredLocalizedTitles,
): LocalizedTitles {
  const changes: LocalizedTitles = {};
  for (const key of localizedTitleKeys) {
    const raw = read(key);
    if (raw === undefined) continue;
    const value = normalizeTitleInput(raw);
    if (value !== (stored?.[key] ?? null)) changes[key] = value;
  }
  return changes;
}
