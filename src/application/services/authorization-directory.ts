import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { IAccountTypeRepository } from "@/application/interfaces/account-type-repository";
import type { AuthorizationSnapshot } from "@/application/interfaces/authorization-repository";
import { AccountClassificationService } from "./account-classification-service";
import {
  AccountStatus,
  isSuperAdminNavigationRole,
  type AccountType,
} from "@/domain/entities/account";

type ClassifiedAccount = AuthenticatedIdentity["user"];

/** Resolves current compatible active role IDs for one account. Missing or incompatible links fail closed. */
export function activeRoleIds(snapshot: AuthorizationSnapshot, userId: number) {
  const account = snapshot.accounts.find(({ id }) => id === userId);
  if (!account) return null;
  const active = new Set<number>();
  const seen = new Set<number>();
  let hasPresentationRole = false;
  for (const link of snapshot.userRoles) {
    if (link.userId !== userId) continue;
    if (seen.has(link.roleId)) return null;
    seen.add(link.roleId);
    if (link.revokedAt !== null) continue;
    const role = snapshot.roles.find(({ id }) => id === link.roleId);
    if (!role || role.accountTypeId !== account.accountTypeId) return null;
    if (isSuperAdminNavigationRole(role.code)) {
      hasPresentationRole = true;
      continue;
    }
    if (role.isActive) active.add(role.id);
  }
  return hasPresentationRole && active.size === 0 ? null : active;
}

/** Shares the protected account classifier with credential and authorization entry points. */
export class AuthorizationDirectory {
  private readonly classification: AccountClassificationService;

  constructor(private readonly types: IAccountTypeRepository) {
    this.classification = new AccountClassificationService(types);
  }

  /** Returns active classified accounts using current assignments from the supplied snapshot. */
  classify(snapshot: AuthorizationSnapshot): Promise<ClassifiedAccount[]> {
    const accounts = snapshot.accounts.flatMap((account) => {
      const roles = activeRoleIds(snapshot, account.id);
      return roles
        ? [
            {
              ...account,
              isActive: account.status === AccountStatus.ACTIVE,
              roleIds: [...roles],
            },
          ]
        : [];
    });
    return this.classification.resolveUsers(accounts, snapshot.roles);
  }

  /** Verifies the complete reference set before resolving an active role classification ID. */
  async activeType(accountTypeId: number) {
    const references = await this.references();
    return references.find(({ id, isActive }) => id === accountTypeId && isActive)?.code;
  }

  /** Resolves a validated active classification reference by its protected code. */
  async referenceId(code: AccountType) {
    return (await this.references()).find((row) => row.code === code && row.isActive)?.id;
  }

  /** Reads the full protected set and validates uniqueness and stable classification codes. */
  private async references() {
    const references = await this.types.list();
    await new AccountClassificationService({ list: async () => references }).resolveUsers([], []);
    return references;
  }
}
