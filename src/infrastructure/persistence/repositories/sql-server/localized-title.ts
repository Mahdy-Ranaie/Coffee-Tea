import { Prisma } from "@prisma/client";
import { normalizeTitleSearch, titleWhitespace, type LocalizedTitles } from "@/lib/localized-title";
import type { Locale } from "@/lib/preferences";

const titleFields = { titleFa: true, titleEn: true } as const;

/** Adds the Prisma title fields only after the caller enables reads for the migrated schema. */
export function selectLocalizedTitleFields(
  locale?: Locale,
): Partial<Record<keyof LocalizedTitles, true>> {
  return locale ? titleFields : {};
}

/** Provides display collations through a fixed allowlist. Stable codes keep their own collation. */
export const titleCollations: Record<Locale, Prisma.Sql> = {
  en: Prisma.sql`Latin1_General_100_CI_AS_SC`,
  fa: Prisma.sql`Persian_100_CI_AS`,
  ar: Prisma.sql`Arabic_100_CI_AS`,
};

/** Resolves title fallbacks with the same whitespace set used by String.trim. */
export function sqlLocalizedTitle(
  locale: Locale,
  fa: Prisma.Sql,
  en: Prisma.Sql,
  fallback: Prisma.Sql,
) {
  const [first, second] = locale === "fa" ? [fa, en] : [en, fa];
  return Prisma.sql`COALESCE(
    NULLIF(TRIM(${titleWhitespace} FROM ${first} COLLATE Latin1_General_100_BIN2), N''),
    NULLIF(TRIM(${titleWhitespace} FROM ${second} COLLATE Latin1_General_100_BIN2), N''),
    ${fallback} COLLATE Latin1_General_100_BIN2)`;
}

/** Supported title match strengths in descending order of specificity. */
export type TitleMatch = "exact" | "prefix" | "partial";

/** Matches exact, prefix or partial title text. Every pattern is bound as a value. */
export function sqlTitleMatches(
  column: Prisma.Sql,
  search: string,
  locale: Locale,
  match: TitleMatch = "partial",
) {
  const literal = normalizeTitleSearch(search).replace(/[~%_\[]/g, "~$&");
  const pattern = (match === "partial" ? "%" : "") + literal + (match === "exact" ? "" : "%");
  return Prisma.sql`LOWER(TRANSLATE(TRIM(${titleWhitespace} FROM ${column} COLLATE Latin1_General_100_BIN2),
    NCHAR(1610) + NCHAR(1603), NCHAR(1740) + NCHAR(1705)) COLLATE Latin1_General_100_CI_AS_SC)
    COLLATE ${titleCollations[locale]} LIKE ${pattern} ESCAPE '~'`;
}

/** Searches both titles under the same locale and bound search input. */
export function sqlTitlePairMatches(
  fa: Prisma.Sql,
  en: Prisma.Sql,
  search: string,
  locale: Locale,
) {
  return Prisma.sql`(${sqlTitleMatches(fa, search, locale)} OR ${sqlTitleMatches(en, search, locale)})`;
}

/** Ranks Persian matches before English matches, each exact before prefix before partial. */
export function sqlTitleRelevance(
  fa: Prisma.Sql[],
  en: Prisma.Sql[],
  search: string,
  locale: Locale,
  relatedMatch?: (language: "fa" | "en", match: TitleMatch) => Prisma.Sql,
) {
  const modes = ["exact", "prefix", "partial"] as const;
  const ranked = (["fa", "en"] as const).flatMap((language) =>
    modes.map((mode) => {
      const columns = language === "fa" ? fa : en;
      const predicates = columns.map((column) => sqlTitleMatches(column, search, locale, mode));
      if (relatedMatch) predicates.push(relatedMatch(language, mode));
      return Prisma.join(predicates, " OR ");
    }),
  );
  return Prisma.sql`CASE ${Prisma.join(
    ranked.map((predicate, rank) => Prisma.sql`WHEN ${predicate} THEN ${rank}`),
    " ",
  )} ELSE 6 END`;
}
