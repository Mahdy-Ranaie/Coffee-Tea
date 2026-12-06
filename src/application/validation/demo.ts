import { z } from "zod";
import { demoDefaultSort, demoSortFields } from "@/application/dto/demo";
import { gridQueryFields } from "@/application/validation/grid-query";
import { demoCategories, demoStatuses } from "@/domain/entities/demo-item";
import { normalizeBusinessText } from "@/lib/business-text.mjs";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export const demoGridQuery = z.strictObject({
  ...gridQueryFields,
  sortBy: z.enum(demoSortFields).default(demoDefaultSort),
  "filter.category": z.enum(demoCategories).optional(),
  "filter.status": z.enum(demoStatuses).optional(),
});

export const demoLabelSchema = z.strictObject({
  label: z
    .string({ error: "label_required" })
    .transform(normalizeBusinessText)
    .pipe(z.string().min(1, "label_required"))
    .pipe(
      z
        .string()
        .min(2, "label_min")
        .max(40, "label_max")
        .regex(/^[\p{L}\p{M}\p{N}\u200c .-]+$/u, "label_format"),
    ),
});
