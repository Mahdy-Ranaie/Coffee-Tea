import { readFileSync } from "node:fs";
import { describe, expect, expectTypeOf, it } from "vitest";
import { AccountStatus } from "@/domain/entities/account";
import { CustomerStatus, UserStatus } from "@/domain/entities/status";
import { getProvisioningLabels } from "@/features/provisioning/messages";

const draft = readFileSync(
  "docs/migrations/drafts/0021_customer_integer_status.sql",
  "utf8",
).replaceAll("\r\n", "\n");

const primaryDraft = readFileSync(
  "docs/migrations/drafts/0022_customer_integer_status_primary.sql",
  "utf8",
).replaceAll("\r\n", "\n");

describe("STATUS-001–004 offline contract", () => {
  it("keeps typed domains distinct and preserves the existing API codes and localized labels", () => {
    expectTypeOf<UserStatus>().not.toMatchTypeOf<CustomerStatus>();
    expect(UserStatus.fromCode(AccountStatus.ACTIVE)).toBe(UserStatus.ACTIVE);
    expect(UserStatus.fromCode(AccountStatus.INACTIVE)).toBe(UserStatus.INACTIVE);
    expect(UserStatus.fromCode(AccountStatus.PENDING_ACTIVATION)).toBe(
      UserStatus.PENDING_ACTIVATION,
    );
    expect([1, 2].map((id) => CustomerStatus.fromId(id).code)).toEqual(["ACTIVE", "INACTIVE"]);
    expect(() => UserStatus.fromCode("1")).toThrow(RangeError);
    expect(() => UserStatus.fromCode("active")).toThrow(RangeError);
    expect(() => CustomerStatus.fromId(3)).toThrow(RangeError);
    expect(Object.isFrozen(UserStatus.ACTIVE)).toBe(true);
    for (const locale of ["en", "fa", "ar"] as const) {
      const labels = getProvisioningLabels(locale);
      expect(labels[UserStatus.PENDING_ACTIVATION.localizationKey]).toBeTruthy();
      expect(labels[CustomerStatus.INACTIVE.localizationKey]).toBeTruthy();
    }
  });

  it("changes only Customer storage and requires the original User lifecycle constraints", () => {
    expect(draft).toContain("OBJECT_ID(N'dbo.CK_users_lifecycle',N'C') IS NULL");
    expect(draft).toContain("OBJECT_ID(N'dbo.CK_users_status_trim',N'C') IS NULL");
    expect(draft).toContain("CASE active WHEN 1 THEN 1 WHEN 0 THEN 2 END");
    expect(draft).toContain("Customer status backfill failed lossless verification");
    expect(draft).toContain("CK_customers_status_id CHECK (status_id IN (1,2))");
    expect(draft).toContain("DF_customers_status_id DEFAULT (1) FOR status_id");
    expect(draft).not.toMatch(/^(?:ALTER TABLE|UPDATE) dbo\.users (?!SET status=N'ACTIVE')/m);
    expect(draft).not.toContain("u.status_id");
    expect(draft).toContain("dbo.customers DROP COLUMN active;");
    expect(draft).not.toMatch(/^(?:CREATE TABLE|CREATE .*INDEX|ALTER TABLE .*FOREIGN KEY)/m);
  });

  it("preserves independent customer state, ACC restoration and the corrected guarded regrant", () => {
    expect(draft).not.toMatch(
      /ALTER PROCEDURE guarded\.(?:DeactivateAccount|ReactivateAccount|RestorePendingActivation)/,
    );
    const activate = draft.split("ALTER PROCEDURE guarded.ActivateInvitation")[1].split("\nGO")[0];
    expect(activate).toContain("@reserved=1 UPDATE dbo.customers SET status_id=1");
    expect(activate).toContain("UPDATE dbo.users SET status=N'ACTIVE'");
    expect(activate).toContain("activation_method=N'OTP'");
    expect(draft).toContain("@email,@first_name,@last_name,N'PENDING_ACTIVATION'");
    const regrant = draft.split("-- Check the proposed grant")[1].split("DECLARE @id int;")[0];
    expect(regrant).toContain("u.status = N'ACTIVE'");
    expect(regrant).toContain("existing.account_type_id<>u.account_type_id");
    expect(regrant).not.toContain("guarded.EligibleAccount");
  });
});

describe("0022 primary Customer status package", () => {
  it("binds deployment to the three-migration primary and verifies the Customer mapping", () => {
    expect(primaryDraft).toContain(
      "DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'",
    );
    expect(primaryDraft).toContain("STATUS_CUSTOMER_PRIMARY_approved_target");
    expect(primaryDraft).toContain("(SELECT COUNT(*) FROM dbo._prisma_migrations) <> 3");
    expect(primaryDraft).not.toContain("20261206000100_multilingual_titles");
    expect(primaryDraft).toContain("EXEC guarded.LockBoundary 1");
    expect(primaryDraft).toContain("CASE active WHEN 1 THEN 1 WHEN 0 THEN 2 END");
    expect(primaryDraft.match(/EXCEPT SELECT id, status_id/g)).toHaveLength(2);
    expect(primaryDraft).toContain("CK_customers_status_id CHECK (status_id IN (1,2))");
    expect(primaryDraft).toContain("DF_customers_status_id DEFAULT (1) FOR status_id");
    expect(primaryDraft).toContain("ALTER TABLE dbo.customers DROP COLUMN active;");
    expect(primaryDraft).not.toMatch(/^(?:ALTER TABLE dbo\.users|GRANT |REVOKE |DENY )/m);
  });

  it("preserves baseline guarded behavior apart from Customer availability storage", () => {
    const baseline = readFileSync(
      "docs/database/migrations/20261202000100_adr26_guarded_writes/migration.sql",
      "utf8",
    ).replaceAll("\r\n", "\n");
    const definitions = [
      ...primaryDraft.matchAll(/^ALTER (FUNCTION|PROCEDURE) guarded\.(\w+)([\s\S]*?)^GO$/gm),
    ];
    expect(definitions.map(([, , name]) => name)).toEqual([
      "EligibleAccount",
      "CustomerByMobile",
      "ProvisionCustomer",
      "RegisterCustomer",
      "ActivateInvitation",
    ]);

    for (const [, kind, name, body] of definitions) {
      const original = baseline
        .split(`CREATE ${kind} guarded.${name}`)[1]
        .split("\nGO")[0]
        .trimEnd();
      const before = body
        .replace("c.status_id = 1", "c.active = 1")
        .replace(
          "SELECT id, CONVERT(bit, CASE WHEN status_id = 1 THEN 1 ELSE 0 END) AS active",
          "SELECT id, active",
        )
        .replace(",[group],status_id,price_list_id", ",[group],active,price_list_id")
        .replace("N'Retail',2,@retail", "N'Retail',0,@retail")
        .replace("id=@customer AND status_id=1", "id=@customer AND active=1")
        .replace("UPDATE dbo.customers SET status_id=1", "UPDATE dbo.customers SET active=1")
        .trimEnd();
      expect(before, name).toBe(original);
    }
  });
});
