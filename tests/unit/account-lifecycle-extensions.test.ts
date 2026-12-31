import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { authorizeAssistedActivation } from "@/application/services/assisted-activation";
import type { AuthorizationContext } from "@/application/services/authorization-service";
import { AccountStatus, AccountType } from "@/domain/entities/account";

it("separates ACC column creation and CHECK binding with only a SQLCMD batch boundary", () => {
  const pinned = readFileSync("docs/migrations/drafts/0024_account_lifecycle_primary.sql", "utf8");
  const replacement = readFileSync(
    "docs/migrations/drafts/0027_account_lifecycle_primary_batch_fix.sql",
    "utf8",
  );
  const statement = "ALTER TABLE dbo.users WITH CHECK ADD CONSTRAINT CK_users_activation_method";
  expect(replacement).not.toBe(pinned);
  expect(replacement).toBe(pinned.replace(`\n${statement}`, `\nGO\n${statement}`));
  expect(replacement.match(/^COMMIT TRANSACTION;$/gm)).toHaveLength(1);
});

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const actor: AuthorizationContext = {
  user: {
    id: 1,
    name: "fixture",
    mobile: "+12025550100",
    accountType: AccountType.STAFF,
    isSuperAdmin: false,
    isActive: true,
    roles: ["Admin"],
  },
  actions: new Set([
    "staff.enter",
    "account.provisionStaff",
    "account.authorizeAssistedActivation",
  ]),
  grants: new Set(["accounts.activateAssisted"]),
};
const target = {
  id: 2,
  label: "fixture",
  status: AccountStatus.PENDING_ACTIVATION,
  classification: AccountType.STAFF,
  isSuperAdmin: false,
  roles: [],
};
const sql = readFileSync("docs/migrations/drafts/0016_account_lifecycle_extensions.sql", "utf8");

describe("account lifecycle extensions", () => {
  it("rejects a menu-only principal without reading the target", async () => {
    const reader = vi.fn(async () => target);
    await expect(
      authorizeAssistedActivation({ ...actor, actions: new Set(["staff.enter"]) }, reader),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(reader).not.toHaveBeenCalled();
  });

  it("closes assisted activation for authorized staff until recipient handoff is available", async () => {
    await expect(authorizeAssistedActivation(actor, async () => target)).rejects.toMatchObject({
      code: "UNAVAILABLE",
    });
    await expect(
      authorizeAssistedActivation(actor, async () => ({
        ...target,
        classification: AccountType.CUSTOMER,
      })),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("requires verified mobile at every SQL proof boundary and leaves onboarding purpose separate", () => {
    for (const name of [
      "IssueChallenge",
      "ReadChallengeVerifier",
      "VerifyChallenge",
      "ReplaceRecoveredCredential",
    ]) {
      const body = sql.split(`ALTER PROCEDURE guarded.${name}`)[1]?.split("\nGO")[0];
      expect(body, name).toContain("verified_mobile_at IS NOT NULL");
    }
    expect(sql).toContain("@purpose = N'registration'");
    expect(sql).toContain("@purpose = N'activation'");
  });

  it("uses enrollment history and credential evidence before restoring to pending", () => {
    const body = sql
      .split("CREATE PROCEDURE guarded.RestorePendingActivation")[1]
      ?.split("\nGO")[0];
    expect(body).toContain("activation_method IS NOT NULL");
    expect(body).toContain("dbo.account_credentials");
    expect(body).toContain("state<>N'SUPERSEDED'");
    expect(body).toContain("SET status=N'PENDING_ACTIVATION'");
    expect(body).toContain("guarded.WriteReceipt 26");
    expect(body).not.toContain("INSERT dbo.account_credentials");
    expect(body).not.toContain("verified_mobile_at=@now");
  });
});
