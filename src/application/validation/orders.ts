import { z } from "zod";
import { customerSorts, orderCommands, orderSorts, productSorts } from "@/application/dto/orders";
import { gridQueryFields } from "@/application/validation/grid-query";
import { businessText } from "@/application/validation/business-text";
import { orderStatuses } from "@/domain/entities/order";
import { asciiDigits } from "@/lib/decimal-text";

const identifier = z.number().int().positive();
const discountValue = z.string().trim().transform(asciiDigits);
const dateValue = z
  .string()
  .trim()
  .transform((value) => asciiDigits(value).replaceAll("/", "-"))
  .pipe(z.string().regex(/^1[2345][0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/));
const filterId = z.string().regex(/^[1-9][0-9]{0,8}$/);
const filterText = z.string().trim().min(1).max(60);

export const orderIdSchema = z.uuid();

export const discountSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("percent"),
    value: discountValue
      .pipe(z.string().regex(/^\d{1,3}(\.\d{1,2})?$/))
      .refine((v) => Number(v) <= 100),
  }),
  z.strictObject({
    kind: z.literal("fixed"),
    value: discountValue.pipe(z.string().regex(/^\d{1,15}$/)),
  }),
]);

/** Caps draft lines and note length consistently in browser controls and server validation. */
export const orderDraftLimits = { maxLines: 40, maxNoteLength: 1000 } as const;

/** Validates a draft from an untrusted caller before pricing or saving it. */
export const orderDraftSchema = z.strictObject({
  customerId: identifier,
  lines: z
    .array(
      z.strictObject({
        variantId: identifier,
        unitId: z.string().min(1).max(24),
        quantity: z
          .string()
          .trim()
          .transform(asciiDigits)
          .pipe(z.string().regex(/^\d{1,7}(\.\d{1,3})?$/))
          .refine((v) => /[1-9]/.test(v)),
        discount: discountSchema,
      }),
    )
    .min(1)
    .max(orderDraftLimits.maxLines),
  orderDiscount: discountSchema,
  useCustomerOffer: z.boolean(),
  notes: businessText.pipe(z.string().max(orderDraftLimits.maxNoteLength)),
});
export const orderEditSchema = z.strictObject({ revision: identifier, draft: orderDraftSchema });
export const orderCommandSchema = z
  .strictObject({
    action: z.enum(orderCommands),
    revision: identifier,
    note: businessText.pipe(z.string().max(500)),
    finalOffer: discountSchema.optional(),
  })
  .superRefine(({ action, note, finalOffer }, ctx) => {
    if ((action === "accept" || action === "cancel") && !note) {
      ctx.addIssue({ code: "custom", path: ["note"], message: "required" });
    }
    if (finalOffer && action !== "complete") {
      ctx.addIssue({ code: "custom", path: ["finalOffer"], message: "unsupported" });
    }
  });

/** Accepts only customer-visible history filters. Ownership always comes from the session. */
export const customerOrderQuery = z.strictObject({
  ...gridQueryFields,
  sortBy: z.enum(["number", "createdAt", "status", "total"]).default("createdAt"),
  sortOrder: gridQueryFields.sortOrder.default("desc"),
  "filter.status": z.enum(orderStatuses).optional(),
});

export const orderGridSchema = z
  .strictObject({
    ...gridQueryFields,
    sortBy: z.enum(orderSorts).default("createdAt"),
    sortOrder: gridQueryFields.sortOrder.default("desc"),
    scope: z.enum(["mine", "admin"]).default("mine"),
    "filter.status": z.enum(orderStatuses).optional(),
    "filter.seller": filterId.optional(),
    "filter.customer": filterId.optional(),
    "filter.from": dateValue.optional(),
    "filter.to": dateValue.optional(),
  })
  .refine(
    (value) =>
      !value["filter.from"] || !value["filter.to"] || value["filter.from"] <= value["filter.to"],
    {
      path: ["filter.to"],
      message: "invalid_date_range",
    },
  );

export const customerGridSchema = z.strictObject({
  ...gridQueryFields,
  kind: z.literal("customers"),
  sortBy: z.enum(customerSorts).default("name"),
  "filter.type": z.enum(["individual", "business"]).optional(),
  "filter.group": businessText.pipe(z.string().min(1).max(60)).optional(),
});
export const productGridSchema = z.strictObject({
  ...gridQueryFields,
  kind: z.literal("products"),
  customerId: filterId.transform(Number),
  sortBy: z.enum(productSorts).default("name"),
  // The selector accepts either an exact category code or a legacy display label.
  "filter.category": filterText.optional(),
});
