import { z } from "zod";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { authenticationMobileSchema, resetPasswordSchema } from "./authentication";
import { gridQueryFields } from "./grid-query";

export const accountIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,15}$/)
  .transform(Number)
  .pipe(z.number().int().positive());
const id = z.number().int().positive();
const name = z.string().trim().min(1).max(100);
const mobile = authenticationMobileSchema;
const credential = {
  mobile,
  password: resetPasswordSchema.shape.password,
  confirmation: resetPasswordSchema.shape.password,
};

/** Requires equivalent password confirmation while preserving the exact password bytes. */
const matchesPassword = (input: { password: string; confirmation: string }) =>
  input.password === input.confirmation;

/** Public registration accepts only the verified mobile, required display name and first password. */
export const registrationSchema = z
  .strictObject({ ...credential, name })
  .refine(matchesPassword, { path: ["confirmation"] });

/** Activation accepts only the intended verified mobile and recipient-owned first password. */
export const activationSchema = z
  .strictObject(credential)
  .refine(matchesPassword, { path: ["confirmation"] });

/** Strict mutation contracts keyed by trusted executable account actions. */
export const provisioningAdminSchemas = {
  "account.provisionStaff": z.strictObject({
    name,
    mobile,
    roleIds: z
      .array(id)
      .min(1)
      .max(20)
      .refine((roles) => new Set(roles).size === roles.length),
  }),
  "account.provisionCustomer": z.strictObject({ name, mobile, existingCustomerId: id.optional() }),
  "account.update": z.strictObject({ id, name }),
  "account.deactivate": z.strictObject({ id }),
  "account.reactivate": z.strictObject({ id }),
  "account.renewInvitation": z.strictObject({ id }),
} as const;

/** Admin mutation name selected from the executable server registry. */
export type ProvisioningAdminAction = keyof typeof provisioningAdminSchemas;

/** Validated input for the selected mutation. */
export type ProvisioningAdminInput<Action extends ProvisioningAdminAction> = z.infer<
  (typeof provisioningAdminSchemas)[Action]
>;

export const accountSorts = ["id", "label", "status", "classification"] as const;

/** Bounded allowlisted account grid parameters. Mobile and credential material are excluded from search. */
export const accountAdminGridSchema = z.strictObject({
  ...gridQueryFields,
  sortBy: z.enum(accountSorts).default("id"),
  "filter.status": z.enum(AccountStatus).optional(),
  "filter.classification": z.enum(AccountType).optional(),
});
