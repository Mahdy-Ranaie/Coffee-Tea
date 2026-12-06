import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { localizedTitleInputSchema } from "@/application/validation/localized-titles";
import {
  normalizeTitleSearch,
  resolveLocalizedTitle,
  titleWhitespace,
} from "@/lib/localized-title";
import {
  sqlLocalizedTitle,
  sqlTitleMatches,
  sqlTitleRelevance,
} from "@/infrastructure/persistence/repositories/sql-server/localized-title";

describe("localized title contract", () => {
  const bilingual = { titleFa: "عنوان", titleEn: "Title" };
  it("uses the approved fallback order for all three locales", () => {
    expect(resolveLocalizedTitle("fa", bilingual, "Legacy")).toBe("عنوان");
    for (const locale of ["en", "ar"] as const) {
      expect(resolveLocalizedTitle(locale, bilingual, "Legacy")).toBe("Title");
      expect(resolveLocalizedTitle(locale, { ...bilingual, titleEn: null }, "Legacy")).toBe(
        "عنوان",
      );
    }
    expect(resolveLocalizedTitle("fa", { ...bilingual, titleFa: null }, "Legacy")).toBe("Title");
  });

  it("uses one explicit whitespace set and preserves the original fallback", () => {
    expect(
      resolveLocalizedTitle("fa", { titleFa: titleWhitespace, titleEn: "\u00a0Title\t" }, "Legacy"),
    ).toBe("Title");
    expect(resolveLocalizedTitle("ar", { titleEn: "", titleFa: null }, " Legacy ")).toBe(
      " Legacy ",
    );
    const sql = sqlLocalizedTitle(
      "fa",
      Prisma.sql`title_fa`,
      Prisma.sql`title_en`,
      Prisma.sql`label`,
    );
    expect(sql.values).toEqual([titleWhitespace, titleWhitespace]);
    expect(sql.sql).toMatch(/TRIM\(\? FROM title_fa/);
  });

  it("normalizes only Yeh and Kaf and binds escaped wildcard characters as data", () => {
    expect(normalizeTitleSearch("ي ك ١ ۱ ـ َ \u200c")).toBe("ی ک ١ ۱ ـ َ \u200c");
    expect(normalizeTitleSearch(" \tTITLE ي \n")).toBe("title ی");
    const sql = sqlTitleMatches(Prisma.sql`title_fa`, "ي%_[~ك", "fa");
    expect(sql.values).toEqual([titleWhitespace, "%ی~%~_~[~~ک%"]);
    expect(sql.sql).toContain("COLLATE Persian_100_CI_AS LIKE");
    expect(sqlTitleMatches(Prisma.sql`title_en`, "TITLE", "ar", "exact").values).toEqual([
      titleWhitespace,
      "title",
    ]);
    expect(sqlTitleMatches(Prisma.sql`title_en`, "TITLE", "en", "prefix").values).toEqual([
      titleWhitespace,
      "title%",
    ]);
  });

  it("ranks Persian before English, and exact before prefix and partial", () => {
    const rank = sqlTitleRelevance([Prisma.sql`title_fa`], [Prisma.sql`title_en`], "title", "en");
    expect(
      rank.values.filter((value) => typeof value === "string" && value !== titleWhitespace),
    ).toEqual(["title", "title%", "%title%", "title", "title%", "%title%"]);
    expect(rank.sql.indexOf("title_fa")).toBeLessThan(rank.sql.indexOf("title_en"));
  });

  it("prepares stored values without folding Persian spelling or treating omissions as clears", () => {
    expect(localizedTitleInputSchema.parse({ titleFa: " ي ك ", titleEn: "\u00a0TiTLE " })).toEqual({
      titleFa: "ي ك",
      titleEn: "title",
    });
    expect(localizedTitleInputSchema.parse({ titleEn: " \t" })).toEqual({ titleEn: null });
    expect(localizedTitleInputSchema.parse({})).toEqual({});
    expect(localizedTitleInputSchema.safeParse({ titleEn: "a".repeat(161) }).success).toBe(false);
    expect(localizedTitleInputSchema.safeParse({ code: "X" }).success).toBe(false);
  });
});
