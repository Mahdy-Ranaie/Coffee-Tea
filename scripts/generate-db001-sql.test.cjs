const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");

const root = join(__dirname, "..");
const sql = readFileSync(
  join(root, "docs/database/migrations/20261201000100_db001_initial/migration.sql"),
  "utf8",
);

test("reproduces the reviewed SQL and validates physical counts", () => {
  const result = JSON.parse(
    execFileSync(process.execPath, ["scripts/generate-db001-sql.cjs", "--check"], { cwd: root }),
  );
  assert.equal(result.tables, 41);
  assert.equal(result.primaryKeys, 41);
  assert.equal(result.foreignKeys, 72);
  assert.equal([...sql.matchAll(/^CREATE TABLE /gm)].length, 41);
  assert.equal(
    [...sql.matchAll(/FOREIGN KEY .* ON DELETE NO ACTION ON UPDATE NO ACTION/g)].length,
    72,
  );
  assert.equal([...sql.matchAll(/ INT IDENTITY\(1,1\)/g)].length, 41);
  assert.match(sql, /hierarchy_path\] hierarchyid NOT NULL/);
  assert.match(sql, /UX_price_list.*WHERE \[price_list_id\] IS NOT NULL/);
  assert.match(sql, /UX_price_customer.*WHERE \[customer_id\] IS NOT NULL/);
});

test("preserves fixture scope and avoids private data and destructive statements", () => {
  const rows = [...sql.matchAll(/^INSERT INTO dbo\.\[(\w+)\]/gm)].map(([, table]) => table);
  const derived = {
    menu_types: 3,
    permission_types: 7,
    permissions: 39,
    trusted_actions: 49,
    user_roles: 19,
    role_permissions: 25,
    account_invitations: 2,
    authorization_audit: 1,
    variant_units: 34,
    price_lists: 2,
  };
  for (const [table, count] of Object.entries(derived))
    assert.equal(rows.filter((name) => name === table).length, count, table);
  assert.equal(rows.filter((table) => !Object.hasOwn(derived, table)).length, 232);
  assert.equal(rows.length, 413);
  assert.equal([...sql.matchAll(/^INSERT INTO dbo\.\[product_prices\]/gm)].length, 69);
  assert.match(sql, /^INSERT INTO dbo\.\[product_prices\].*101, 1, 2, NULL, 775000/m);
  assert.doesNotMatch(
    sql,
    /^INSERT INTO dbo\.\[(?:account_credentials|auth_sessions|refresh_token_hashes|otp_challenges|recovery_grants|provisioning_grants)\]/m,
  );
  assert.doesNotMatch(sql, /\b(?:DROP|TRUNCATE)\s+(?:TABLE|DATABASE)\b/i);
  assert.match(sql, /ROLLBACK TRANSACTION/);
});
