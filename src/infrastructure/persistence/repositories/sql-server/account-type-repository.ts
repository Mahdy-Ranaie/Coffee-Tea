import "server-only";

import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { IAccountTypeRepository } from "@/application/interfaces/account-type-repository";
import { AccountType, type AccountTypeReference } from "@/domain/entities/account";
import { storedLocalizedTitlesSchema } from "@/application/validation/localized-titles";
import type { Locale } from "@/lib/preferences";
import { selectLocalizedTitleFields } from "./localized-title";

const rowSchema = z.object({
  id: z.int().positive(),
  code: z.enum(AccountType),
  isSystem: z.literal(true),
  active: z.boolean(),
});

/** Read-only account classification adapter for the restricted runtime connection. */
export class SqlServerAccountTypeRepository implements IAccountTypeRepository {
  /** Receives the verified runtime Prisma client or its transaction client. */
  constructor(private readonly client: Pick<PrismaClient, "accountType">) {}

  /** @inheritDoc */
  async list(locale?: Locale): Promise<readonly AccountTypeReference[]> {
    const rows = await this.client.accountType.findMany({
      select: {
        id: true,
        code: true,
        isSystem: true,
        active: true,
        ...selectLocalizedTitleFields(locale),
      },
      orderBy: { id: "asc" },
    });
    const schema = rowSchema.extend({ titles: storedLocalizedTitlesSchema.optional() });
    const parsed = z.array(schema).safeParse(
      rows.map(({ titleFa, titleEn, ...reference }) => ({
        ...reference,
        ...(locale ? { titles: { titleFa, titleEn } } : {}),
      })),
    );
    if (!parsed.success)
      throw new Error("SQL Server returned invalid account classification data.");
    return parsed.data.map(({ active, titles, ...reference }) => ({
      ...reference,
      isActive: active,
      ...(titles ? { titles } : {}),
    }));
  }
}
