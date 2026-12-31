/**
 * Provides classification of accounts and roles.
 * @module accounts
 */

import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { IAccountTypeRepository } from "@/application/interfaces/account-type-repository";
import {
  AccountType,
  isSuperAdminNavigationRole,
  type AccountTypeReference,
  type Role,
  type User,
} from "@/domain/entities/account";

const reservedRoleTypes = new Map<string, AccountType>([
  ["Admin", AccountType.STAFF],
  ["Seller", AccountType.STAFF],
  ["Accountant", AccountType.STAFF],
  ["Customer", AccountType.CUSTOMER],
]);

/**
 * Resolves foreign keys to stable classifications before accounts can enter authorization policy.
 * @serviceId account-classification
 */
export class AccountClassificationService {
  constructor(private readonly accountTypes: IAccountTypeRepository) {}

  /**
   * Projects active accounts whose roles, customer association and Super Admin flag match their classification.
   * @param users - Account records from the directory.
   * @param roles - Available role definitions, including inactive roles.
   * @returns The eligible accounts with stable account and role codes, in input order.
   * @throws Error if the reference set or the directory has duplicate or inconsistent keys.
   * @see {@link application/interfaces/account-type-repository!IAccountTypeRepository}
   */
  async resolveUsers(
    users: readonly User[],
    roles: readonly Role[],
  ): Promise<AuthenticatedIdentity["user"][]> {
    const records = await this.accountTypes.list();
    const typesById = new Map<number, AccountTypeReference>(
      records.map((record) => [record.id, record]),
    );
    const codes = new Set(records.map((record) => record.code));
    const expectedCodes = Object.values(AccountType);
    if (
      records.length !== expectedCodes.length ||
      typesById.size !== records.length ||
      expectedCodes.some((code) => !codes.has(code)) ||
      records.some(
        (record) => !record.isSystem || !Number.isSafeInteger(record.id) || record.id < 1,
      )
    ) {
      throw new Error("Invalid account type reference data.");
    }

    const rolesById = new Map(roles.map((role) => [role.id, role]));
    if (
      rolesById.size !== roles.length ||
      new Set(roles.map(({ code }) => code)).size !== roles.length ||
      new Set(users.map(({ id }) => id)).size !== users.length
    ) {
      throw new Error("Duplicate account or role keys.");
    }

    return users.flatMap((user) => {
      const type = typesById.get(user.accountTypeId);
      if (
        !user.isActive ||
        !type?.isActive ||
        (user.isSuperAdmin && type.code !== AccountType.STAFF) ||
        (user.customerId !== undefined && type.code !== AccountType.CUSTOMER)
      )
        return [];
      const roleCodes: string[] = [];
      for (const roleId of user.roleIds) {
        const role = rolesById.get(roleId);
        if (!role?.isActive || role.accountTypeId !== type.id) return [];
        if (isSuperAdminNavigationRole(role.code)) continue;
        const reservedType = reservedRoleTypes.get(role.code);
        if (reservedType !== undefined && reservedType !== type.code) return [];
        roleCodes.push(role.code);
      }
      if (user.roleIds.length && roleCodes.length === 0) return [];
      const { id, name, mobile, isSuperAdmin, isActive, customerId } = user;
      return [
        {
          id,
          name,
          mobile,
          isSuperAdmin,
          isActive,
          accountType: type.code,
          roles: roleCodes,
          ...(customerId === undefined ? {} : { customerId }),
        },
      ];
    });
  }
}
