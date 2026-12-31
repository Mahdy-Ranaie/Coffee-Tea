const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { inspect } = require("./check-db-relational-keys.cjs");

const root = join(__dirname, "..");
const database = "docs/database/";
const directory = database + "ssms/guarded/";
const migrationPath = database + "migrations/20261202000100_adr26_guarded_writes/migration.sql";
const load = (path) => readFileSync(join(root, path));
const text = (path) => load(path).toString("utf8");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sql = text(migrationPath);
const assignment = text(directory + "05-assign-cutover-permissions.sql");
const verification = text(directory + "06-verify-cutover-permissions.sql");
const isolatedVerification = text(directory + "02-verify-isolated.sql");
const recoveryCheck = text(directory + "04-check-recovery-state.sql");
const procedures = new Map(
  [...sql.matchAll(/^-- GWP-(\d{3})\r?\nCREATE PROCEDURE guarded\.(\w+)([\s\S]*?)^GO\s*$/gm)].map(
    ([, id, name, body]) => [id, { name, body }],
  ),
);

test("owner entry points allow local Shared Memory or encrypted TCP and preserve the original login", () => {
  const allowedTransport =
    /WHERE session_id = @@SPID\s+AND \(\s+net_transport = N'Shared memory'\s+OR \(\s+net_transport = N'TCP'\s+AND encrypt_option = N'TRUE'\s+\)\s+\)/;
  const normalize = (entry) => entry.replace(/\s+/g, "");
  const owner = "ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1ORSUSER_SNAME()<>ORIGINAL_LOGIN()";
  for (const [entry, error] of [
    [sql, "51300"],
    [assignment, "51326"],
    [verification, "51326"],
  ]) {
    const preflight = entry.split("THROW " + error)[0];
    assert.match(preflight, allowedTransport);
    const guard = normalize(preflight);
    assert.ok(guard.includes(owner));
    assert.ok(guard.includes("c23018\\MYSQL"));
    assert.ok(guard.includes("crossdbownershipchaining"));
    assert.ok(guard.includes("@@TRANCOUNT<>0"));
  }
  for (const [entry, error] of [
    [isolatedVerification, "51321"],
    [recoveryCheck, "51325"],
  ]) {
    const guard = entry.split("THROW " + error)[0];
    assert.match(guard, allowedTransport);
    assert.match(
      guard,
      /AND \(net_transport <> N'Shared memory'\s+OR \(IS_SRVROLEMEMBER\(N'sysadmin'\) = 1 AND SUSER_SNAME\(\) = ORIGINAL_LOGIN\(\)\)\)\)/,
    );
    assert.ok(guard.includes("c23018\\MYSQL"));
    assert.ok(guard.includes("N'ProductFlow_Dev_ADR26_Isolated'"));
  }
  assert.match(
    verification,
    /separate certificate-validated TCP records for both application identities/,
  );
  assert.match(
    text(directory + "01-deploy-isolated.sql"),
    /^:r docs\/database\/migrations\/20261202000100_adr26_guarded_writes\/migration\.sql\r?$/m,
  );
});

test("the 25 approved names have implementations and exactly individual grants", () => {
  const contracts = text(database + "DB-ACCESS-002-PROCEDURE-CONTRACTS.md");
  const inventory = contracts
    .split("## Procedure inventory")[1]
    .split("## Transaction ownership")[0];
  const declared = [...inventory.matchAll(/^\| GWP-(\d{3}) `guarded\.(\w+)`/gm)];
  assert.equal(declared.length, 25);
  assert.equal(procedures.size, 25);
  for (const [, id, name] of declared) {
    assert.equal(procedures.get(id)?.name, name);
    assert.match(
      procedures.get(id).body,
      /SET LOCK_TIMEOUT 4000;[\s\S]*EXEC guarded\.LockBoundary [01]/,
    );
    assert.match(assignment, new RegExp("GRANT EXECUTE ON OBJECT::guarded\\." + name + " TO "));
    assert.match(verification, new RegExp("\\(N'" + name + "'\\)"));
    assert.match(isolatedVerification, new RegExp("\\(N'" + name + "'\\)"));
  }
  assert.equal((assignment.match(/GRANT EXECUTE/g) ?? []).length, 25);
  assert.doesNotMatch(assignment, /GRANT EXECUTE ON SCHEMA|GRANT .*TO \[ProductFlow_App\]/i);
  assert.doesNotMatch(sql, /sp_executesql|EXECUTE AS|\bEXEC\s*\(/i);
});

test("the Unit extension matches its separately approved procedure inventory", () => {
  const contracts = text(database + "DB-ACCESS-002-PROCEDURE-CONTRACTS.md");
  const extension = contracts.split("## UNIT-API-001 guarded extension")[1];
  const declared = [...extension.matchAll(/^\| GWP-(\d{3}) `(guarded\.\w+)`/gm)];
  const { operations } = JSON.parse(text("docs/migrations/drafts/UNIT-API-001.manifest.json"));
  assert.deepEqual(
    declared.map(([, id, procedure]) => [Number(id), procedure]),
    operations.map(({ procedureId, procedure }) => [procedureId, procedure]),
  );
});

test("mutations claim the original receipt and preserve caller-owned transactions", () => {
  const ids = [...procedures.keys()].filter(
    (id) => !["009", "010", "013", "024", "025"].includes(id),
  );
  assert.equal(ids.length, 20);
  for (const id of ids) {
    const body = procedures.get(id).body;
    assert.match(body, new RegExp("ClaimReceipt " + Number(id) + ","));
    assert.match(body, new RegExp("WriteReceipt " + Number(id) + ","));
    assert.doesNotMatch(body, /\b(?:BEGIN|COMMIT|ROLLBACK) TRANSACTION\b/);
  }
  assert.match(sql, /@issued_at <= DATEADD\(hour, -24, @now\)/);
  assert.match(
    sql,
    /@stored_binding = @binding[\s\S]*@stored_request = @request AND @stored_version = @key_version/,
  );
  assert.match(sql, /transaction_isolation_level = 4/);
  assert.match(sql, /@LockOwner = N'Transaction'/);
});

test("recovery requires bound proof and refresh-only logout targets the linked session", () => {
  assert.match(
    sql,
    /ALTER TABLE dbo\.recovery_grants ADD challenge_id INT NULL, binding_hash BINARY\(32\) NULL, binding_key_version SMALLINT NULL/,
  );
  assert.match(sql, /FOREIGN KEY \(challenge_id\) REFERENCES dbo\.otp_challenges\(id\)/);
  assert.match(
    sql,
    /challenge_id IS NULL AND binding_hash IS NULL AND binding_key_version IS NULL AND consumed_at IS NOT NULL/,
  );
  assert.match(
    procedures.get("014").body,
    /INSERT dbo\.recovery_grants \(hash,user_id,expires_at,challenge_id,binding_hash,binding_key_version\)/,
  );
  const reset = procedures.get("015").body;
  assert.match(reset, /g\.binding_hash = @browser AND g\.binding_key_version = @browser_version/);
  assert.match(reset, /@current <> @version/);
  const logout = procedures.get("017").body;
  assert.match(logout, /@actor int = NULL, @actor_session nvarchar\(64\) = NULL/);
  assert.match(logout, /@refresh_matched = 1[\s\S]*session_id = @locked AND hash = @token/);
  assert.match(
    logout,
    /UPDATE dbo\.auth_sessions SET revoked_at = SYSUTCDATETIME\(\) WHERE id = @locked AND revoked_at IS NULL/,
  );
  assert.doesNotMatch(logout, /UPDATE dbo\.refresh_token_hashes/);
});

test("cutover removes protected grants and rejects inherited privilege and unknown isolation", () => {
  for (const table of [
    "account_credentials",
    "auth_sessions",
    "refresh_token_hashes",
    "otp_challenges",
    "recovery_grants",
    "auth_rate_windows",
    "provisioning_grants",
  ]) {
    assert.match(assignment, new RegExp("REVOKE SELECT, INSERT ON OBJECT::dbo\\." + table));
    assert.match(assignment, new RegExp("REVOKE UPDATE ON OBJECT::dbo\\." + table));
  }
  assert.match(
    assignment,
    /DENY SELECT, INSERT, UPDATE, DELETE, ALTER, CONTROL, REFERENCES, VIEW DEFINITION ON OBJECT::dbo\._prisma_migrations/,
  );
  assert.match(verification, /N'UNVERIFIED DATABASE'/);
  assert.match(
    verification,
    /HAS_PERMS_BY_NAME\(o\.qualified,N'OBJECT',p\.permission,c\.name,N'COLUMN'\)/,
  );
  assert.match(verification, /Maintenance users must remain dormant/);
});

test("administrative writes check current authority and reject stale edits", () => {
  for (const id of [
    "001",
    "002",
    "005",
    "006",
    "007",
    "008",
    "018",
    "019",
    "020",
    "021",
    "022",
    "023",
  ]) {
    const body = procedures.get(id).body;
    assert.match(body, /LockBoundary 1/);
    assert.match(
      body,
      /external_id = @actor_session AND user_id = @actor AND revoked_at IS NULL AND expires_at > @now/,
    );
    assert.match(body, /StaffAction\(@actor, N'staff.enter', N'staff.access', @now\)/);
    assert.match(body, /authorization_audit/);
  }
  assert.match(
    procedures.get("019").body,
    /@expected_label[\s\S]*@expected_normalized[\s\S]*@expected_description/,
  );
  assert.match(
    procedures.get("023").body,
    /u\.id<>@target AND a\.type_code=N'STAFF' AND a\.is_super_admin=1/,
  );
});

test("additive and frozen hashes, schema counts and original QA scenarios are intact", () => {
  for (const manifest of [
    directory + "ADR26-CHECKSUMS.json",
    database + "ssms/DB-EXEC-001-CHECKSUMS.json",
  ]) {
    const { files } = JSON.parse(text(manifest));
    assert.equal(files.length, manifest.startsWith(directory) ? 6 : 7);
    for (const file of files) assert.equal(hash(load(file.path)), file.sha256, file.path);
  }
  assert.equal(
    hash(load(database + "ssms/DB-EXEC-001-CHECKSUMS.json")),
    "0a181b2d65f90f0dfb0755ea96424351088d1a2ad44640a96ed10008abc486d5",
  );
  const scenarios = text(database + "QA-002-SQL-SERVER.md").match(/^- QA2-\d{2} [^\r\n]+/gm);
  assert.equal(scenarios.length, 60);
  assert.equal(
    hash(scenarios.join("\n")),
    "00545c70ce8af88e57c462142eff3eccd9bf59c067a546adcee22e7d72e1a567",
  );
  assert.deepEqual(inspect(text(database + "schema.prisma")), { models: 42, relationships: 72 });
});
