import { z } from "zod";
import { isSuperAdminNavigationRole } from "@/domain/entities/account";
import { businessText } from "./business-text";
import { gridQueryFields } from "./grid-query";
import { localizedTitleFields, storedLocalizedTitlesSchema } from "./localized-titles";

const id = z.number().int().positive();
const metadata = {
  label: businessText.pipe(z.string().min(1).max(100)),
  description: businessText.pipe(z.string().max(400)),
};
const permissionCode = z
  .string()
  .trim()
  .max(100)
  .regex(/^[a-z][a-z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/);
const roleCode = z
  .string()
  .trim()
  .max(60)
  .regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/)
  .refine((code) => !isSuperAdminNavigationRole(code));

/** Request bodies keyed by the trusted administrative operation selected by the server. */
export const authorizationMutationSchemas = {
  "role.create": z.strictObject({
    code: roleCode,
    accountTypeId: id,
    ...metadata,
    ...localizedTitleFields,
  }),
  "role.update": z
    .strictObject({
      id,
      ...metadata,
      ...localizedTitleFields,
      expectedTitles: storedLocalizedTitlesSchema.optional(),
    })
    .refine(
      ({ titleFa, titleEn, expectedTitles }) =>
        (titleFa !== undefined || titleEn !== undefined) === (expectedTitles !== undefined),
    ),
  "role.deactivate": z.strictObject({ id }),
  "permission.create": z.strictObject({ code: permissionCode, ...metadata }),
  "permission.update": z.strictObject({ id, ...metadata }),
  "permission.deactivate": z.strictObject({ id }),
  "assignment.userRoleGrant": z.strictObject({ userId: id, roleId: id }),
  "assignment.userRoleRevoke": z.strictObject({ userId: id, roleId: id }),
  "assignment.rolePermissionGrant": z.strictObject({ roleId: id, permissionId: id }),
  "assignment.rolePermissionRevoke": z.strictObject({ roleId: id, permissionId: id }),
  "account.superAdminUpdate": z.strictObject({ userId: id, value: z.boolean() }),
} as const;

export const authorizationSorts = ["code", "label", "status", "classification", "id"] as const;
export const assignmentModules = [
  "accounts",
  "rbac",
  "audit",
  "catalog",
  "customer",
  "staff",
  "orders",
  "other",
] as const;
export const assignmentPermissionTypes = [
  "READ",
  "CREATE",
  "UPDATE",
  "DELETE",
  "EXECUTE",
  "EXPORT",
  "APPROVE",
  "unclassified",
] as const;

/** Bounded shared grid query with explicit filters and stable sort fields. */
export const authorizationGridSchema = z.strictObject({
  ...gridQueryFields,
  sortBy: z.enum(authorizationSorts).default("code"),
  "filter.status": z.enum(["active", "inactive"]).optional(),
  "filter.classification": z.enum(["STAFF", "CUSTOMER"]).optional(),
  "filter.role": z
    .string()
    .regex(/^[1-9][0-9]{0,14}$/)
    .optional(),
  "filter.permission": z
    .string()
    .regex(/^[1-9][0-9]{0,14}$/)
    .optional(),
});

/** Role-scoped assignment filters keep link state distinct from record activity. */
export const scopedAssignmentGridSchema = authorizationGridSchema.extend({
  "filter.assignment": z.enum(["assigned", "unassigned"]).optional(),
  "filter.module": z.enum(assignmentModules).optional(),
  "filter.permissionType": z.enum(assignmentPermissionTypes).optional(),
});

/** Name of an implemented mutation schema. */
export type AuthorizationMutation = keyof typeof authorizationMutationSchemas;

/** Validated body for one administrative mutation. */
export type AuthorizationMutationInput<Operation extends AuthorizationMutation> = z.infer<
  (typeof authorizationMutationSchemas)[Operation]
>;
