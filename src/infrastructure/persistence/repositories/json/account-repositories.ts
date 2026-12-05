import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { IAccountTypeRepository } from "@/application/interfaces/account-type-repository";
import { AccountStatus, AccountType, type Role, type User } from "@/domain/entities/account";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const id = z.number().int().positive();
const references = z.array(
  z.strictObject({
    id,
    code: z.enum(AccountType),
    isSystem: z.literal(true),
    isActive: z.boolean(),
  }),
);
const roles = z.array(
  z.strictObject({ id, code: z.string().min(1), accountTypeId: id, isActive: z.boolean() }),
);
const users = z
  .array(
    z
      .strictObject({
        id,
        name: z.string().min(1),
        mobile: z.string().regex(/^\+120255501[0-9]{2}$/),
        accountTypeId: id,
        customerId: id.optional(),
        roleIds: z
          .array(id)
          .min(1)
          .refine((values) => new Set(values).size === values.length),
        isSuperAdmin: z.boolean(),
        status: z.enum(AccountStatus),
        verifiedMobileAt: id.optional(),
        activationIssuerId: id.optional(),
      })
      .refine((user) =>
        user.status === AccountStatus.PENDING_ACTIVATION
          ? !user.isSuperAdmin &&
            user.verifiedMobileAt === undefined &&
            user.activationIssuerId !== undefined
          : user.verifiedMobileAt !== undefined &&
            user.activationIssuerId === undefined &&
            (!user.isSuperAdmin || user.status === AccountStatus.ACTIVE),
      ),
  )
  .refine(
    (records) =>
      new Set(records.map(({ id }) => id)).size === records.length &&
      new Set(records.map(({ mobile }) => mobile)).size === records.length,
  );

/** Validated identity fixture with derived activity for the existing User classifier. */
export type AccountFixture = User & {
  status: AccountStatus;
  verifiedMobileAt?: number;
  activationIssuerId?: number;
};

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Reads and validates a fixture before any row can take part in account classification. */
async function readFixture<T>(root: string, file: string, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(JSON.parse(await readFile(join(root, file), "utf8")));
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Loads system references from immutable seed files and exposes only their read contract. */
export class JsonAccountTypeRepository implements IAccountTypeRepository {
  constructor(private readonly root: string) {}

  /** {@inheritDoc application/interfaces/account-type-repository!IAccountTypeRepository#list} */
  list() {
    return readFixture(this.root, "account-types.json", references);
  }
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Loads synthetic account and role records against the selected protected reference source. */
export async function readAccountDirectory(
  root: string,
  accountTypes: IAccountTypeRepository = new JsonAccountTypeRepository(root),
): Promise<{
  accounts: AccountFixture[];
  availableRoles: Role[];
}> {
  const [records, availableRoles, types] = await Promise.all([
    readFixture(root, "users.json", users),
    readFixture(root, "roles.json", roles),
    accountTypes.list(),
  ]);
  const byType = new Map(types.map(({ id, code }) => [id, code]));
  const byRole = new Map(availableRoles.map((role) => [role.id, role]));
  const byUser = new Map(records.map((user) => [user.id, user]));
  const customers = records.flatMap(({ customerId }) =>
    customerId === undefined ? [] : [customerId],
  );
  if (
    new Set(customers).size !== customers.length ||
    records.some((record) => {
      const classification = byType.get(record.accountTypeId);
      const issuer = record.activationIssuerId ? byUser.get(record.activationIssuerId) : undefined;
      return (
        !classification ||
        (classification === AccountType.CUSTOMER) !== (record.customerId !== undefined) ||
        (record.isSuperAdmin && classification !== AccountType.STAFF) ||
        (record.activationIssuerId !== undefined &&
          (!issuer?.isSuperAdmin || issuer.status !== AccountStatus.ACTIVE)) ||
        record.roleIds.some((id) => {
          const role = byRole.get(id);
          return !role?.isActive || role.accountTypeId !== record.accountTypeId;
        })
      );
    })
  )
    throw new Error("Invalid synthetic account relationships.");
  const accounts = records.map((record) => ({
    ...record,
    isActive: record.status === AccountStatus.ACTIVE,
  }));
  return { accounts, availableRoles };
}
