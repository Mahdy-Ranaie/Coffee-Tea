import { z } from "zod";
import { localizedTitleMaxLength, normalizeTitleInput } from "@/lib/localized-title";

const title = z
  .string()
  .nullable()
  .transform(normalizeTitleInput)
  .pipe(z.string().max(localizedTitleMaxLength).nullable());

/** Optional title-write fields. Omission preserves a value and explicit null clears it. */
export const localizedTitleFields = {
  titleFa: title.optional(),
  titleEn: title.optional(),
} as const;

/** Validates title-only payloads for authorized write and migration preparation. */
export const localizedTitleInputSchema = z.strictObject(localizedTitleFields);

/** Expected stored values for optimistic concurrency. Compare these without normalizing. */
export const storedLocalizedTitlesSchema = z.strictObject({
  titleFa: z.string().max(localizedTitleMaxLength).nullable(),
  titleEn: z.string().max(localizedTitleMaxLength).nullable(),
});
