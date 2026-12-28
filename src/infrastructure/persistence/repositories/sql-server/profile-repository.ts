import "server-only";
import { CustomerStatus } from "@/domain/entities/status";

import { Prisma, type PrismaClient } from "@prisma/client";
import type { IProfileRepository } from "@/application/interfaces/profile-repository";
import { AccountStatus, AccountType } from "@/domain/entities/account";

/** Reads the personal profile through the restricted runtime Prisma connection. */
export class SqlServerProfileRepository implements IProfileRepository {
  /** Receives the existing restricted client or a read transaction client. */
  constructor(
    private readonly client: Pick<PrismaClient, "$queryRaw">,
    private readonly localized = false,
  ) {}

  /** @inheritDoc */
  async readOwnProfile(accountId: number, accountType: AccountType, customerId: number | null) {
    if (accountType === AccountType.CUSTOMER && customerId === null) return null;
    const [row] = await this.client.$queryRaw<
      {
        name: string;
        verifiedMobile: string | null;
        customerName: string | null;
        customerCode: string | null;
        titleFa?: string | null;
        titleEn?: string | null;
      }[]
    >`
      SELECT u.name, CASE WHEN u.verified_mobile_at IS NOT NULL THEN u.mobile END AS verifiedMobile,
        c.name AS customerName, c.code AS customerCode
        ${this.localized ? Prisma.sql`, t.title_fa AS titleFa, t.title_en AS titleEn` : Prisma.empty}
      FROM dbo.users u
      JOIN dbo.account_types t ON t.id = u.account_type_id
      LEFT JOIN dbo.customers c ON c.id = u.customer_id AND c.status_id = ${CustomerStatus.ACTIVE.id}
        AND t.code = ${AccountType.CUSTOMER} AND c.id = ${customerId}
      WHERE u.id = ${accountId} AND u.status = ${AccountStatus.ACTIVE}
        AND t.code = ${accountType} AND t.active = 1 AND t.is_system = 1
        AND ((t.code = ${AccountType.STAFF} AND u.customer_id IS NULL)
          OR (t.code = ${AccountType.CUSTOMER} AND c.id IS NOT NULL));
    `;
    if (!row) return null;
    return {
      name: row.name,
      verifiedMobile: row.verifiedMobile,
      accountType,
      ...(this.localized
        ? { classificationTitles: { titleFa: row.titleFa, titleEn: row.titleEn } }
        : {}),
      customer:
        row.customerName !== null && row.customerCode !== null
          ? { name: row.customerName, code: row.customerCode }
          : null,
    };
  }
}
