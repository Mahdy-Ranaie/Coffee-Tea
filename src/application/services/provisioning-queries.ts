import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { AccountAdminRow, AccountQuery } from "@/application/dto/provisioning";
import type { IAccountTypeRepository } from "@/application/interfaces/account-type-repository";
import type { IProvisioningReader } from "@/application/interfaces/account-provisioning-repository";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import type { GridPage } from "@/types/data-grid";
import type { AuthorizationAction } from "./authorization-actions";
import { AuthorizationDelegation } from "./authorization-delegation";
import {
  AuthorizationError,
  isAuthorizationError,
  requireAuthorizationAction,
  type AuthorizationService,
} from "./authorization-service";

/** Grid adapter for authorized account and staff role projections. */
export type ProvisioningGrid = (
  rows: readonly AccountAdminRow[],
  query: AccountQuery,
) => Promise<GridPage<AccountAdminRow>>;

/** Reads only the requested account page after checking the supplied current authorities. */
export type ProvisioningPageReader = (
  query: AccountQuery,
  authorize: (
    snapshot: Awaited<ReturnType<IProvisioningReader["readProvisioningDirectory"]>>,
  ) => Promise<void>,
  projectRows: (
    snapshot: Awaited<ReturnType<IProvisioningReader["readProvisioningDirectory"]>>,
    ids: ReadonlySet<number>,
  ) => Promise<AccountAdminRow[]>,
) => Promise<GridPage<AccountAdminRow>>;

/** Applies the list query to staff roles that already passed the service delegation policy. */
export type StaffRolePageReader = ProvisioningGrid;

/** Independently authorizes account reading, detail access and delegable staff role selection. */
export class ProvisioningQueries {
  constructor(
    private readonly reader: IProvisioningReader,
    private readonly authorization: AuthorizationService,
    private readonly types: IAccountTypeRepository,
    private readonly grid: ProvisioningGrid,
    private readonly clock: () => number,
    private readonly pageReader?: ProvisioningPageReader,
    private readonly rolePageReader?: StaffRolePageReader,
  ) {}

  /** Searches and pages account projections after verifying the executable list action. */
  async list(identity: AuthenticatedIdentity | null, query: AccountQuery) {
    if (this.pageReader) {
      if (!identity) throw new AuthorizationError("UNAUTHENTICATED");
      return this.pageReader(
        query,
        async ({ authorization }) => {
          const actor = await this.authorization.resolve(identity, authorization);
          requireAuthorizationAction(actor, "staff.enter");
          requireAuthorizationAction(actor, "account.list");
        },
        async (snapshot, ids) => this.projectAccounts(snapshot, await this.activeTypes(), ids),
      );
    }
    return this.grid(await this.accounts(identity, "account.list"), query);
  }

  /** Returns the current limited detail for a single ID after independent authorization. */
  async detail(identity: AuthenticatedIdentity | null, id: number) {
    const [record] = await this.accounts(identity, "account.detail", id);
    if (!record) throw new AuthorizationError("NOT_FOUND");
    return record;
  }

  /** Lists only active compatible staff roles the current actor may grant. */
  async staffRoleOptions(identity: AuthenticatedIdentity | null, query: AccountQuery) {
    const { snapshot, actor, types } = await this.context(identity, "account.roleOptions");
    const delegation = new AuthorizationDelegation(actor, snapshot.authorization);
    const rows = snapshot.authorization.roles.flatMap((role) => {
      if (!role.isActive || types.get(role.accountTypeId) !== AccountType.STAFF) return [];
      try {
        delegation.requireRole(role.id, false, true);
      } catch (error) {
        if (isAuthorizationError(error) && error.code === "FORBIDDEN") return [];
        throw error;
      }
      return [
        {
          id: role.id,
          label: role.label,
          status: AccountStatus.ACTIVE,
          classification: AccountType.STAFF,
          roles: [],
          isSuperAdmin: false,
        },
      ];
    });
    return (this.rolePageReader ?? this.grid)(rows, query);
  }

  /** Projects administrative rows and current role summaries without returning a mobile or credential. */
  private async accounts(
    identity: AuthenticatedIdentity | null,
    action: AuthorizationAction,
    id?: number,
  ) {
    const { snapshot, types } = await this.context(identity, action, id);
    return this.projectAccounts(snapshot, types, id === undefined ? undefined : new Set([id]));
  }

  /** Applies the existing safe account projection to one committed directory snapshot. */
  private projectAccounts(
    snapshot: Awaited<ReturnType<IProvisioningReader["readProvisioningDirectory"]>>,
    types: ReadonlyMap<number, AccountType>,
    ids?: ReadonlySet<number>,
  ) {
    const { accounts, roles, userRoles } = snapshot.authorization;
    const at = this.clock();
    const selected = ids ? accounts.filter(({ id }) => ids.has(id)) : accounts;
    return selected.flatMap(
      ({ id, name, status, accountTypeId, isSuperAdmin, verifiedMobileAt }) => {
        const classification = types.get(accountTypeId);
        if (!classification) return [];
        const assignments = userRoles.filter(
          (link) => link.userId === id && link.revokedAt === null,
        );
        const invitation = snapshot.invitations.find((invite) => invite.accountId === id);
        return [
          {
            id,
            label: name,
            status,
            classification,
            isSuperAdmin,
            roles: roles
              .filter(
                (role) =>
                  role.isActive &&
                  role.accountTypeId === accountTypeId &&
                  assignments.some(({ roleId }) => role.id === roleId),
              )
              .map(({ label }) => label),
            invitationExpiresAt: invitation?.expiresAt,
            invitationExpired: invitation ? invitation.expiresAt <= at : undefined,
            reactivationEligible:
              status === AccountStatus.INACTIVE && verifiedMobileAt !== undefined,
          },
        ];
      },
    );
  }

  /** Uses a consistent grant and account snapshot for the authorization decision and projection. */
  private async context(
    identity: AuthenticatedIdentity | null,
    action: AuthorizationAction,
    id?: number,
  ) {
    if (!identity) throw new AuthorizationError("UNAUTHENTICATED");
    const snapshot = await this.reader.readProvisioningDirectory(id);
    const actor = await this.authorization.resolve(identity, snapshot.authorization);
    requireAuthorizationAction(actor, "staff.enter");
    requireAuthorizationAction(actor, action);
    return { snapshot, actor, types: await this.activeTypes() };
  }

  /** Resolves active classification codes for safe account and delegation projections. */
  private async activeTypes() {
    return new Map(
      (await this.types.list())
        .filter(({ isActive }) => isActive)
        .map(({ id, code }) => [id, code]),
    );
  }
}
