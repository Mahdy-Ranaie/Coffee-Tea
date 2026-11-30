import { z } from "zod";
import { gridQueryFields } from "./grid-query";

const id = z.number().int().positive();
const metadata = {
  label: z.string().trim().min(1).max(100),
  description: z.string().trim().max(400),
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
  .regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/);

/** Request bodies keyed by the trusted administrative operation selected by the server. */
export const authorizationMutationSchemas = {
  "role.create": z.strictObject({ code: roleCode, accountTypeId: id, ...metadata }),
  "role.update": z.strictObject({ id, ...metadata }),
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

/** Name of an implemented mutation schema. */
export type AuthorizationMutation = keyof typeof authorizationMutationSchemas;

/** Validated body for one administrative mutation. */
export type AuthorizationMutationInput<Operation extends AuthorizationMutation> = z.infer<
  (typeof authorizationMutationSchemas)[Operation]
>;
