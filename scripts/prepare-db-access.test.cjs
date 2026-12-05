const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const policy = require("../docs/database/DB-ACCESS-001-PERMISSIONS.json");

const root = join(__dirname, "..");
const read = (file) => readFileSync(join(root, file), "utf8");
const sql = (name) => read("docs/database/ssms/access/" + name + ".sql");
const role = sql("02-assign-runtime-role");
const verify = sql("03-verify-runtime-access");

test("primary runtime guards exclude only the local server mapping", () => {
  for (const script of [role, verify]) {
    assert.match(
      script,
      /FROM sys\.linked_logins AS l\s+WHERE l\.server_id <> 0 AND l\.local_principal_id IN \(0, @login_id\)/,
    );
    assert.match(script, /permission_name = N'VIEW ANY DATABASE' AND state = 'D'/);
  }
});

test("isolated linked-server guards exclude only the local server and retain wildcard mappings", () => {
  for (const [name, principal] of [
    ["01-configure-runtime-login", "writer_login_id"],
    ["02-assign-runtime-role", "login_id"],
    ["03-verify-runtime-access", "login_id"],
    ["05-assign-cutover-permissions", "writer_login_id"],
    ["06-verify-cutover-permissions", "writer_login_id"],
    ["07-verify-application-connection", null],
  ]) {
    const script = read("docs/database/ssms/access/isolated/" + name + ".sql");
    const predicates = [
      ...script.matchAll(/FROM sys\.linked_logins(?: AS l)?\s+WHERE ([^\r\n]+)/g),
    ];
    assert.equal((script.match(/sys\.linked_logins/g) ?? []).length, principal ? 1 : 0, name);
    if (principal) {
      assert.equal(
        predicates[0]?.[1].replace(/\bl\./g, "").trim(),
        "server_id <> 0 AND local_principal_id IN (0, @" +
          principal +
          ")" +
          (principal === "writer_login_id" ? ")" : ""),
        name,
      );
    }
  }
});

test("isolated verification uses exact collation on both sides of inventory comparisons", () => {
  const runtime = sql("isolated/03-verify-runtime-access");
  const cutover = sql("isolated/06-verify-cutover-permissions");
  const collation = "COLLATE Latin1_General_100_BIN2";
  const databases = `SELECT database_id, name ${collation}, state, user_access FROM `;
  for (const [left, right] of [
    ["@databases", "sys.databases"],
    ["sys.databases", "@databases"],
  ]) {
    assert.ok(runtime.includes(`${databases}${left}\n  EXCEPT ${databases}${right}`));
  }
  assert.match(runtime, /THROW 51217, 'The database inventory changed/);

  const permissionFields = `class,major_id,minor_id,permission_name ${collation},state ${collation}`;
  const catalog = `SELECT grantee_principal_id,${permissionFields} FROM sys.database_permissions`;
  const allowed = `SELECT grantee,${permissionFields} FROM @allowed`;
  assert.ok(
    cutover.includes(
      `${catalog}\n        WHERE grantee_principal_id IN (SELECT id FROM @principals)\n        EXCEPT ${allowed}`,
    ),
  );
  assert.ok(cutover.includes(`${allowed}\n        EXCEPT ${catalog}`));
  assert.match(cutover, /THROW 51334, 'Database catalog grants differ/);
  for (const permission of ["p.permission_name", "p.permission"]) {
    assert.ok(
      cutover.includes(`a.permission_name ${collation}=${permission} ${collation} AND a.state='G'`),
    );
  }
});

test("isolated verifiers separate disabled-login checks from enabled connectivity and bound msdb access", () => {
  const runtime = sql("isolated/03-verify-runtime-access");
  const cutover = sql("isolated/06-verify-cutover-permissions");
  const connection = sql("isolated/07-verify-application-connection");
  const connect = /ISNULL\(HAS_PERMS_BY_NAME\(NULL, N'SERVER', N'CONNECT SQL'\), 0\) <> 1/;
  for (const [script, flag] of [
    [runtime, "runtimeDisabled"],
    [cutover, "loginDisabled"],
  ]) {
    assert.match(script, new RegExp(`ISNULL\\(@${flag}, 0\\) = 0 AND ${connect.source}`));
    assert.ok(
      script.indexOf(`DECLARE @${flag} bit = (SELECT is_disabled`) <
        script.indexOf("EXECUTE AS LOGIN"),
    );
    assert.match(script, /database_id = 4 AND name = N'msdb'\s+AND state = 0 AND user_access = 0/);
    assert.match(script, /IF HAS_DBACCESS\(N'msdb'\) IS NULL\s+THROW 51217/);
    assert.match(
      script,
      /IF HAS_DBACCESS\(N'msdb'\) = 1\s+EXEC msdb\.sys\.sp_executesql @msdbProbe/,
    );
    assert.match(script, /USER_NAME\(\) <> N''guest''/);
    assert.match(script, /WHERE o\.is_ms_shipped = 0/);
    assert.match(script, /N''backupset''/);
    assert.match(script, /N''dbo\.sp_start_job''/);
    assert.match(script, /HAS_PERMS_BY_NAME\(sensitive\.name, N''OBJECT'', N''EXECUTE''\) = 1/);
  }
  assert.match(
    runtime,
    /name NOT IN \(N'ProductFlow_Dev_ADR26_Isolated', N'master', N'tempdb', N'msdb'\)\s+AND HAS_DBACCESS\(name\) = 1/,
  );
  assert.match(cutover, /name NOT IN \(N'master',N'tempdb',N'msdb'\)/);
  assert.match(cutover, /ISNULL\(HAS_DBACCESS\(name\),1\)<>0/);
  assert.match(connection, connect);
  assert.doesNotMatch(verify, /@msdbProbe|@runtimeDisabled/);
});

test("isolated provisioning keeps both history checks and supports guarded cutover", () => {
  const target = "ProductFlow_Dev_ADR26_Isolated";
  const batch = (name) => read("docs/database/ssms/access/isolated/" + name + ".sql");
  const configure = batch("01-configure-runtime-login");
  for (const login of ["ProductFlow_App", "ProductFlow_GuardedWriter"]) {
    assert.ok(
      configure.includes("ALTER LOGIN [" + login + "] WITH DEFAULT_DATABASE = [" + target + "]"),
    );
    assert.ok(configure.includes("PRINT N'WARNING (isolated development only): " + login));
  }
  for (const script of [
    configure,
    batch("02-assign-runtime-role"),
    batch("03-verify-runtime-access"),
    batch("05-assign-cutover-permissions"),
    batch("06-verify-cutover-permissions"),
  ]) {
    assert.doesNotMatch(script, /USE \[ProductFlow_Dev\]|DEFAULT_DATABASE = \[ProductFlow_Dev\]/);
    assert.match(script, /COUNT_BIG\(\*\) FROM dbo\._prisma_migrations\) <> 2/);
    for (const manifest of [
      "../docs/database/ssms/DB-EXEC-001-CHECKSUMS.json",
      "../docs/database/ssms/guarded/ADR26-CHECKSUMS.json",
    ]) {
      const { path, sha256 } = require(manifest).files.find((file) =>
        file.path.endsWith("/migration.sql"),
      );
      assert.ok(script.includes(path.split("/").at(-2)));
      assert.ok(script.includes(sha256));
    }
    assert.equal(
      (script.match(/finished_at IS NOT NULL AND rolled_back_at IS NULL/g) ?? []).length,
      2,
    );
    assert.match(script, /net_transport = N'Shared memory'/);
    assert.doesNotMatch(script, /^\s*(?:DENY|REVOKE) VIEW ANY DATABASE /m);
  }
  const guardedAssignment = batch("05-assign-cutover-permissions");
  const guardedVerify = batch("06-verify-cutover-permissions");
  assert.equal(
    (guardedAssignment.match(/^\s*GRANT EXECUTE ON OBJECT::guarded\./gm) ?? []).length,
    25,
  );
  for (const script of [
    configure,
    batch("02-assign-runtime-role"),
    batch("03-verify-runtime-access"),
    guardedAssignment,
    guardedVerify,
  ]) {
    assert.match(
      script,
      /IF NOT EXISTS \(\s+SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id = SUSER_ID\(N'ProductFlow_App'\)\s+AND class = 100 AND permission_name = N'VIEW ANY DATABASE' AND state = 'D'\s+\)\s+PRINT N'WARNING/,
    );
    assert.doesNotMatch(script, /Expected database discovery denial for both/);
  }
  for (const script of [guardedAssignment, guardedVerify]) {
    assert.match(
      script,
      /PRINT N'WARNING \(isolated development only\): ProductFlow_GuardedWriter/,
    );
    assert.match(script, /OR \(permission_name=N'VIEW ANY DATABASE' AND state=N'D'\)/);
  }
  for (const script of [batch("03-verify-runtime-access"), guardedVerify]) {
    assert.match(script, /permission_name NOT IN \(N'CONNECT SQL', N'VIEW ANY DATABASE'\)/);
  }
  assert.match(
    sql("01-configure-runtime-login"),
    /^DENY VIEW ANY DATABASE TO \[ProductFlow_App\];/m,
  );
  assert.match(verify, /permission_name <> N'CONNECT SQL'/);
  assert.match(guardedVerify, /ISNULL\(HAS_DBACCESS\(name\),1\)<>0/);
  const connection = batch("07-verify-application-connection");
  assert.match(connection, /net_transport=N'TCP' AND encrypt_option=N'TRUE'/);
  assert.doesNotMatch(connection, /Shared memory/);
  assert.match(connection, /ISNULL\(HAS_DBACCESS\(N'ProductFlow_Dev'\), 1\) <> 0/);
});

test("reproduces the three credential-free SQL artifacts with guarded contexts", () => {
  execFileSync(process.execPath, ["scripts/prepare-db-access.cjs", "--check"], { cwd: root });
  const login = sql("01-configure-runtime-login");
  assert.match(login, /^USE \[master\];/m);
  assert.match(
    login,
    /ALTER LOGIN \[ProductFlow_App\] WITH DEFAULT_DATABASE = \[ProductFlow_Dev\],\s+CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;/,
  );
  for (const batch of [login, role, verify]) {
    assert.match(batch, /c23018\\MYSQL/);
    assert.match(
      batch,
      /WHERE session_id = @@SPID\s+AND \(\s+net_transport = N'Shared memory'\s+OR \(\s+net_transport = N'TCP'\s+AND encrypt_option = N'TRUE'\s+\)\s+\)\s+\)\s+THROW 51202/,
    );
    assert.match(
      batch,
      /ISNULL\(IS_SRVROLEMEMBER\(N'sysadmin'\), 0\) <> 1\s+OR SUSER_SNAME\(\) <> ORIGINAL_LOGIN\(\) OR @@TRANCOUNT <> 0/,
    );
    assert.doesNotMatch(
      batch,
      /\b(?:CREATE LOGIN|PASSWORD\s*=|ALTER LOGIN [^;]* ENABLE|WITH GRANT OPTION)\b/i,
    );
  }
  for (const batch of [role, verify]) {
    assert.match(batch, /^USE \[ProductFlow_Dev\];/m);
    assert.match(batch, /bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab/);
    assert.match(batch, /finished_at IS NOT NULL AND rolled_back_at IS NULL/);
    assert.match(batch, /is_policy_checked = 1 AND is_expiration_checked = 0/);
  }
  assert.match(
    role,
    /is_disabled = 1[\s\S]*BEGIN TRANSACTION[\s\S]*CREATE USER[\s\S]*ALTER ROLE[\s\S]*COMMIT TRANSACTION[\s\S]*ROLLBACK TRANSACTION/,
  );
});

test("covers the 41 physical tables with only reviewed object and column grants", () => {
  const migration = read("docs/database/migrations/20261201000100_db001_initial/migration.sql");
  const tables = new Map(
    [...migration.matchAll(/^CREATE TABLE dbo\.\[(\w+)\] \(\n([\s\S]*?)^\);/gm)].map(
      ([, name, columns]) => [
        name,
        [...columns.matchAll(/^  \[(\w+)\] /gm)].map(([, column]) => column),
      ],
    ),
  );
  const grants = [
    ...role.matchAll(
      /^  GRANT (SELECT|INSERT|UPDATE) ON OBJECT::\[dbo\]\.\[(\w+)\](?: \(\[(\w+)\]\))? TO \[ProductFlow_Runtime\];$/gm,
    ),
  ];
  assert.equal(tables.size, 41);
  assert.deepEqual(
    new Set([...grants.map(([, , table]) => table), ...policy.deferred]),
    new Set(tables.keys()),
  );
  assert.equal(
    new Set(grants.map(([, verb, table, column]) => [verb, table, column].join("."))).size,
    grants.length,
  );
  assert.equal([...role.matchAll(/^\s*GRANT /gm)].length, grants.length + 1);
  assert.match(role, /^  GRANT CONNECT TO \[ProductFlow_Runtime\];$/m);
  for (const [table, columns] of tables) {
    const tableGrants = grants.filter(([, , name]) => name === table);
    const actualColumns = tableGrants
      .filter(([, verb]) => verb === "UPDATE")
      .map(([, , , column]) => column);
    assert.deepEqual(
      actualColumns,
      policy.readInsertAndUpdate[table] ?? policy.readAndUpdate[table] ?? [],
      table,
    );
    assert.ok(
      actualColumns.every((column) => columns.includes(column)),
      table,
    );
    assert.equal(
      tableGrants.some(([, verb]) => verb === "SELECT"),
      !policy.appendOnly.includes(table) && !policy.deferred.includes(table),
      table,
    );
    const insert =
      policy.readAndAppend.includes(table) ||
      policy.appendOnly.includes(table) ||
      Object.hasOwn(policy.readInsertAndUpdate, table);
    assert.equal(
      tableGrants.some(([, verb]) => verb === "INSERT"),
      insert,
      table,
    );
  }
  assert.doesNotMatch(
    role,
    /^\s*GRANT (?:DELETE|ALTER|CONTROL|EXECUTE|IMPERSONATE|REFERENCES)\b|\bdb_(?:owner|datawriter|datareader)\b/im,
  );
});

test("protects the registries, append-only records and migration history", () => {
  for (const table of ["permissions", "trusted_actions", "account_types", "permission_types"]) {
    assert.match(role, new RegExp("GRANT SELECT ON OBJECT::\\[dbo\\]\\.\\[" + table + "\\]"));
    assert.doesNotMatch(
      role,
      new RegExp("GRANT (?:INSERT|UPDATE) ON OBJECT::\\[dbo\\]\\.\\[" + table + "\\]"),
    );
  }
  for (const table of [
    "authentication_audit",
    "authorization_audit",
    "order_audit",
    "order_revisions",
    "order_items",
    "order_acceptances",
    "order_status_events",
    "invoices",
    "inventory_movements",
  ]) {
    assert.match(role, new RegExp("GRANT INSERT ON OBJECT::\\[dbo\\]\\.\\[" + table + "\\]"));
    assert.doesNotMatch(
      role,
      new RegExp("GRANT UPDATE ON OBJECT::\\[dbo\\]\\.\\[" + table + "\\]"),
    );
  }
  for (const operation of [
    "SELECT",
    "INSERT",
    "UPDATE",
    "DELETE",
    "ALTER",
    "CONTROL",
    "REFERENCES",
    "VIEW DEFINITION",
  ])
    assert.ok(
      role.includes(
        "DENY " + operation + " ON OBJECT::[dbo].[_prisma_migrations] TO [ProductFlow_Runtime];",
      ),
    );
  assert.doesNotMatch(role, /GRANT [^;]+\[_prisma_migrations\]/);
});

test("verification compares exact and effective permissions without persistent writes", () => {
  assert.match(
    verify,
    /@expected EXCEPT SELECT \* FROM @actual[\s\S]*@actual EXCEPT SELECT \* FROM @expected/,
  );
  assert.match(verify, /EXECUTE AS LOGIN = 'ProductFlow_App' WITH COOKIE INTO @cookie/);
  assert.match(verify, /HAS_DBACCESS\(name\) = 1/);
  assert.match(verify, /HAS_DBACCESS\(name\) IS NULL/);
  assert.match(verify, /WHERE state <> 0 OR user_access <> 0/);
  assert.match(
    verify,
    /REVERT WITH COOKIE = @cookie;[\s\S]*EXCEPT SELECT database_id, name, state, user_access FROM sys\.databases/,
  );
  assert.match(verify, /catalog\.type IN \('U', 'V', 'IF', 'TF', 'FT'\)/);
  assert.match(verify, /DATABASE_PRINCIPAL_ID\(N'public'\)[\s\S]*IsMSShipped/);
  assert.match(verify, /EXEC master\.sys\.sp_executesql @systemDatabaseProbe/);
  assert.match(verify, /EXEC tempdb\.sys\.sp_executesql @systemDatabaseProbe/);
  assert.match(verify, /sys\.fn_my_permissions\(NULL, N'SERVER'\)/);
  assert.match(verify, /HAS_PERMS_BY_NAME\(o\.name, N'OBJECT', p\.name, c\.name, N'COLUMN'\)/);
  assert.match(verify, /BEGIN CATCH[\s\S]*REVERT WITH COOKIE = @cookie/);
  assert.doesNotMatch(
    verify,
    /^\s*(?:CREATE|ALTER|DROP|GRANT|DENY|REVOKE|UPDATE|DELETE|TRUNCATE|DBCC)\s|^\s*INSERT\s+INTO\s+(?!@)/im,
  );
});

test("keeps maintenance identities dormant and withholds authority-changing runtime grants", () => {
  for (const name of ["ProductFlow_PermissionMaintenance", "ProductFlow_RetentionMaintenance"]) {
    assert.ok(role.includes("CREATE USER [" + name + "] WITHOUT LOGIN;"));
    assert.ok(role.includes("REVOKE CONNECT FROM [" + name + "];"));
    assert.ok(verify.includes("N'" + name + "'"));
    assert.ok(
      !role.split("\n").some((line) => /(?:GRANT|ADD MEMBER) /.test(line) && line.includes(name)),
    );
  }
  assert.match(verify, /authentication_type = 0/);
  assert.match(verify, /execute_as_principal_id IN \(SELECT principal_id FROM @maintenance\)/);
  assert.doesNotMatch(
    role,
    /GRANT INSERT ON OBJECT::\[dbo\]\.\[(?:users|roles|user_roles|role_permissions)\]/,
  );
  assert.doesNotMatch(
    role,
    /GRANT UPDATE ON OBJECT::\[dbo\]\.\[users\] \(\[(?:is_super_admin|status|verified_mobile_at)\]\)/,
  );
  assert.doesNotMatch(role, /GRANT UPDATE ON OBJECT::\[dbo\]\.\[(?:user_roles|role_permissions)\]/);
  assert.doesNotMatch(role, /GRANT SELECT ON OBJECT::\[dbo\]\.\[inventory_movements\]/);
  for (const name of policy.deferred) assert.ok(!role.includes("[dbo].[" + name + "]"));
  for (const batch of [sql("01-configure-runtime-login"), role, verify])
    assert.doesNotMatch(batch, /(?:GRANT|REVOKE|DENY) CONNECT (?:TO|FROM) \[?guest\]?\b/i);
});
