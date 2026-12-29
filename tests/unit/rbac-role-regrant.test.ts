import { readFileSync } from "node:fs";
import { Prisma, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { GuardedAdministration } from "@/server/composition/guarded-administration";

const migration = readFileSync(
  "docs/migrations/drafts/0019_rbac_user_role_regrant.sql",
  "utf8",
).replaceAll("\r\n", "\n");
const baseline = readFileSync(
  "docs/database/migrations/20261202000100_adr26_guarded_writes/migration.sql",
  "utf8",
).replaceAll("\r\n", "\n");
const primary = readFileSync(
  "docs/migrations/drafts/0023_rbac_user_role_regrant_primary.sql",
  "utf8",
).replaceAll("\r\n", "\n");
const procedure =
  /^(?:CREATE|ALTER) PROCEDURE guarded\.ChangeUserRoleAssignment\n[\s\S]+?(?=^GO$)/m;

/** Removes the grant eligibility block so unrelated changes are detectable byte for byte. */
function outsideGrantCheck(sql: string) {
  return sql
    .replace(/^CREATE /, "ALTER ")
    .replace(
      /    (?:-- Check the proposed grant[^\n]*\n    )?IF @grant=1 AND NOT EXISTS \([\s\S]+?(?=    DECLARE @id int;)/,
      "",
    );
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Captures the adapter's calls without opening a connection or executing SQL. */
function guardedFixture(...results: { outcome: number; reason: string; resource_id?: number }[]) {
  const calls: Prisma.Sql[] = [];
  const $queryRaw = vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
    const sql = Prisma.sql(strings, ...values);
    if (sql.sql.includes("SYSUTCDATETIME()")) return [{ utc: "2026-12-08T00:00:00.0000000" }];
    calls.push(sql);
    if (sql.sql.includes("guarded.RecordVerifiedRejection"))
      return [{ contract_version: 1, outcome: 1, reason: "OK", audit_id: 1 }];
    return [{ contract_version: 1, ...results.shift() }];
  });
  const findFirst = vi.fn().mockResolvedValue({ id: 11 });
  const $transaction = vi.fn((work: (transaction: { $queryRaw: typeof $queryRaw }) => unknown) =>
    work({ $queryRaw }),
  );
  const client = { userRole: { findFirst }, $transaction } as unknown as PrismaClient;
  return {
    service: new GuardedAdministration(client, client, new Uint8Array(32), 1),
    calls,
    findFirst,
    $transaction,
  };
}

const input = { userId: 1003, roleId: 201 };
const actor = { accountId: 1, sessionReference: "verified-session" };

describe("RBAC-BUG-001 guarded regrant", () => {
  it("binds 0023 to the post-0022 primary and keeps the approved 0019 procedure except for Customer availability", () => {
    const pinnedProcedure = migration.match(procedure)?.[0];
    expect(pinnedProcedure).toBeDefined();
    expect(primary.match(procedure)?.[0]).toBe(
      pinnedProcedure?.replace(
        "c.id=u.customer_id AND c.active=1",
        "c.id=u.customer_id AND c.status_id=1",
      ),
    );
    expect(primary).toContain("DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'");
    expect(primary).toContain("RBAC_BUG_001_PRIMARY_approved_target");
    expect(primary).toContain("(SELECT COUNT(*) FROM dbo._prisma_migrations) <> 3");
    expect(primary).not.toContain("20261206000100_multilingual_titles");
    expect(primary).toContain("COL_LENGTH(N'dbo.customers',N'active') IS NOT NULL");
    expect(primary).toContain(
      "name=N'CK_customers_status_id' AND is_not_trusted=0 AND is_disabled=0",
    );
    expect(primary).toContain("OBJECT_DEFINITION(OBJECT_ID(N'guarded.EligibleAccount',N'IF'))");
    expect(primary).toContain("EXEC guarded.LockBoundary 1");
    expect(primary.match(/^ALTER .*$/gm)).toEqual([
      "ALTER PROCEDURE guarded.ChangeUserRoleAssignment",
    ]);
    expect(primary).not.toMatch(/^(?:GRANT|DENY|REVOKE|DROP|CREATE) /m);
  });

  it("changes only target grant eligibility and preserves the append, revoke, audit and receipt statements", () => {
    const updated = migration.match(procedure)?.[0] ?? "";
    const original = baseline.match(procedure)?.[0] ?? "";
    expect(updated).not.toBe(original.replace(/^CREATE /, "ALTER "));
    expect(outsideGrantCheck(updated)).toBe(outsideGrantCheck(original));
    expect(updated).toContain("WHERE user_id=@target AND role_id=@role AND revoked_at IS NULL");
    expect(updated).toContain("INSERT dbo.user_roles(user_id,role_id,granted_by,granted_at)");
    expect(updated).toContain(
      "UPDATE dbo.user_roles SET revoked_at=@now,revoked_by=@actor WHERE id=@id",
    );
    expect(updated.indexOf("INSERT dbo.authorization_audit")).toBeLessThan(
      updated.indexOf("EXEC guarded.WriteReceipt 21"),
    );
    expect(migration.match(/^ALTER .*$/gm)).toEqual([
      "ALTER PROCEDURE guarded.ChangeUserRoleAssignment",
    ]);
    expect(migration).not.toMatch(/^(?:GRANT|DENY|REVOKE|DROP|CREATE) /m);
  });

  it("permits a roleless target while checking active status, protected classification and compatible links", () => {
    const grant = migration.split("-- Check the proposed grant")[1]?.split("DECLARE @id int;")[0];
    expect(grant).not.toContain("guarded.EligibleAccount");
    expect(grant).not.toMatch(/\bAND EXISTS \(SELECT 1 FROM dbo\.user_roles/);
    expect(grant).toContain("u.status=N'ACTIVE'");
    expect(grant).toContain("r.account_type_id=t.id AND r.active=1");
    expect(grant).toContain("t.active=1 AND t.is_system=1");
    expect(grant).toContain("c.id=u.customer_id AND c.active=1");
    expect(grant).toContain("ur.revoked_at IS NULL");
    expect(grant).toContain("existing.account_type_id<>u.account_type_id");
    expect(grant).toContain("r.code<>N'Customer' OR t.code=N'CUSTOMER'");
  });

  it("binds the current occurrence for revoke and appends through the same procedure on regrant", async () => {
    const success = (resource_id: number) => ({ outcome: 1, reason: "OK", resource_id });
    const { service, calls, findFirst, $transaction } = guardedFixture(
      success(11),
      success(11),
      success(12),
    );
    await expect(service.execute(actor, "assignment.userRoleGrant", input)).resolves.toEqual({
      id: 11,
    });
    await expect(service.execute(actor, "assignment.userRoleRevoke", input)).resolves.toEqual({
      id: 11,
    });
    await expect(service.execute(actor, "assignment.userRoleGrant", input)).resolves.toEqual({
      id: 12,
    });
    expect(findFirst).toHaveBeenCalledExactlyOnceWith({
      where: { userId: input.userId, roleId: input.roleId, revokedAt: null },
      select: { id: true },
    });
    expect(calls.map(({ values }) => values.slice(-4))).toEqual([
      [1003, 201, true, null],
      [1003, 201, false, 11],
      [1003, 201, true, null],
    ]);
    expect(calls.every(({ sql }) => sql.includes("EXEC guarded.ChangeUserRoleAssignment"))).toBe(
      true,
    );
    expect($transaction).toHaveBeenNthCalledWith(3, expect.any(Function), {
      isolationLevel: "Serializable",
      timeout: 10000,
    });
  });

  it("rejects a missing actor and preserves the audited forbidden result from the guarded procedure", async () => {
    const { service, calls, $transaction } = guardedFixture({ outcome: 3, reason: "FORBIDDEN" });
    await expect(service.execute(null, "assignment.userRoleGrant", input)).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
    expect($transaction).not.toHaveBeenCalled();
    await expect(service.execute(actor, "assignment.userRoleGrant", input)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(calls[1].sql).toContain("EXEC guarded.RecordVerifiedRejection");
    expect(calls[1].values.slice(-3)).toEqual([21, "assignment.userRoleGrant", "FORBIDDEN"]);
  });
});
