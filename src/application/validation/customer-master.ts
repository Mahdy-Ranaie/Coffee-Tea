import { z } from "zod";
import type { CustomerMasterRow } from "@/application/dto/customer-master";
import { authenticationMobileSchema } from "./authentication";
import { businessText } from "./business-text";
import { gridQueryFields } from "./grid-query";
import { catalogManagementId } from "./catalog-management";

const name = businessText.pipe(z.string().min(1).max(100));
const businessName = businessText
  .pipe(z.string().max(160))
  .transform((value) => value || null)
  .nullable();
// Select existing stored labels exactly; legacy label spelling is preserved.
const group = z
  .string()
  .min(1)
  .max(60)
  .refine((value) => value === value.trim());
const expectedState = z
  .string()
  .regex(/^[A-Fa-f0-9]{64}$/)
  .transform((value) => value.toUpperCase());

/** Omit linked and untouched contacts so a metadata edit preserves the original stored spelling. */
export function customerMobileChange(
  row: Pick<CustomerMasterRow, "linked" | "mobile">,
  draft: string,
) {
  return row.linked || draft === (row.mobile ?? "") ? {} : { mobile: draft };
}

/** Immutable identity, status, account links, debt, offers and credit cannot be supplied by callers. */
export const customerMasterSchemas = {
  create: z.strictObject({
    name,
    businessName: businessName.optional(),
    mobile: authenticationMobileSchema,
    type: z.enum(["individual", "business"]).default("individual"),
    group: group.default("Retail"),
    priceListId: catalogManagementId.optional(),
  }),
  update: z.strictObject({
    id: catalogManagementId,
    expectedState,
    name,
    businessName,
    mobile: authenticationMobileSchema.optional(),
    group,
    priceListId: catalogManagementId,
  }),
};

/** Independent actions are bound to trusted operations, never to client-selected permissions. */
export const customerMasterActions = {
  create: "customers.create",
  update: "customers.update",
} as const;
/** Trusted Customer master operation discriminator. */
export type CustomerMasterOperation = keyof typeof customerMasterSchemas;
/** Maximum UTF-8 bytes accepted by the standalone Customer mutation boundary. */
export const customerMasterRequestBytes = 4096;

/** Allowlisted fields, status filters and bounded server paging. */
export const customerMasterQuerySchema = z.strictObject({
  ...gridQueryFields,
  sortBy: z.enum(["name", "code", "id", "statusId"]).default("name"),
  statusId: z.enum(["1", "2"]).optional(),
});
/** Bounded group or price-list option queries. */
export const customerMasterOptionsQuerySchema = z.strictObject({
  ...gridQueryFields,
  kind: z.enum(["groups", "priceLists"]),
});
/** Validated and normalized Customer management query. */
export type CustomerMasterQuery = z.output<typeof customerMasterQuerySchema>;
/** Validated existing association query. */
export type CustomerMasterOptionsQuery = z.output<typeof customerMasterOptionsQuerySchema>;
