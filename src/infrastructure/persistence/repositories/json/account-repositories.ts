import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { IAccountTypeRepository } from "@/application/interfaces/account-type-repository";
import { AccountType } from "@/domain/entities/account";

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
const users = z.array(
  z.strictObject({
    id,
    name: z.string().min(1),
    mobile: z.string().min(1),
    accountTypeId: id,
    customerId: id.optional(),
    roleIds: z.array(id),
    isSuperAdmin: z.boolean(),
    isActive: z.boolean(),
  }),
);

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
/** Loads validated account and role records from the same seed directory. */
export async function readAccountDirectory(root: string) {
  const [accounts, availableRoles] = await Promise.all([
    readFixture(root, "users.json", users),
    readFixture(root, "roles.json", roles),
  ]);
  return { accounts, availableRoles };
}
