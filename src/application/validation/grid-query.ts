import { z } from "zod";
import { gridPageSizes, sortOrders } from "@/types/data-grid";
import { validationFields } from "@/application/validation/errors";
import { businessText } from "./business-text";

const positiveInteger = z
  .string()
  .regex(/^[1-9][0-9]*$/)
  .transform(Number);

export const gridSearchMaxLength = 100;
export const gridSearch = businessText.pipe(z.string().max(gridSearchMaxLength));

export const gridQueryFields = {
  page: positiveInteger.pipe(z.number().int().max(1_000_000)).default(1),
  pageSize: positiveInteger.pipe(z.literal(gridPageSizes)).default(gridPageSizes[0]),
  search: gridSearch.default(""),
  sortOrder: z.enum(sortOrders).default("asc"),
};

/** Rejects unknown and repeated parameters before validating grid values and defaults. */
export function parseGridQuery<Shape extends z.ZodRawShape>(
  schema: z.ZodObject<Shape>,
  params: Iterable<[string, string]>,
) {
  const values = new Map<string, string>();
  for (const [name, value] of params) {
    if (!Object.hasOwn(schema.shape, name) || values.has(name)) {
      return { ok: false as const, fields: { request: ["unsupported_or_repeated_parameter"] } };
    }
    values.set(name, value);
  }

  const parsed = schema.safeParse(Object.fromEntries(values));
  if (!parsed.success) return { ok: false, fields: validationFields(parsed.error) } as const;
  return { ok: true, data: parsed.data } as const;
}
