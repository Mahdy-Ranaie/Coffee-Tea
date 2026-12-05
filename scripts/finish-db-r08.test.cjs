const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");

const script = readFileSync(join(__dirname, "finish-db-r08.ps1"), "utf8");

test("DB-R08 access statements use explicit, checked SQL Server scopes", () => {
  const action = script.slice(
    script.indexOf("-- Deny only"),
    script.indexOf("COMMIT TRANSACTION;"),
  );
  const batches = [...action.matchAll(/EXEC \[(\w+)\]\.sys\.sp_executesql N'((?:[^']|'')*)';/g)];
  assert.deepEqual(
    batches.map(([, catalog]) => catalog),
    ["ProductFlow_Dev_ADR26_Isolated", "master"],
  );
  const [isolatedSql, masterSql] = batches.map(([, , sql]) => sql.replaceAll("''", "'"));
  assert.match(isolatedSql, /^\s*IF DB_NAME\(\).*<>N'ProductFlow_Dev_ADR26_Isolated'/);
  assert.match(masterSql, /^\s*IF DB_NAME\(\).*<>N'master'/);
  assert.match(isolatedSql, /DENY CONNECT TO \[ProductFlow_App\]/);
  assert.match(isolatedSql, /DENY CONNECT TO \[ProductFlow_GuardedWriter\]/);
  assert.doesNotMatch(isolatedSql, /ALTER LOGIN|DENY VIEW ANY DATABASE/);
  assert.match(masterSql, /DENY VIEW ANY DATABASE TO \[ProductFlow_GuardedWriter\]/);
  assert.match(masterSql, /ALTER LOGIN \[ProductFlow_App\] ENABLE/);
  assert.doesNotMatch(masterSql, /DENY CONNECT/);
  assert.doesNotMatch(
    action.replace(/EXEC \[\w+\]\.sys\.sp_executesql N'(?:[^']|'')*';/g, ""),
    /ALTER LOGIN|DENY /,
  );
});

test("DB-R08 scope changes skip matching permission and login state", () => {
  for (const login of ["ProductFlow_App", "ProductFlow_GuardedWriter"]) {
    assert.match(
      script,
      new RegExp(`DATABASE_PRINCIPAL_ID\\(N''${login}''\\) AND state=''D''\\)\\s+DENY CONNECT`),
    );
  }
  assert.match(
    script,
    /SUSER_ID\(N''ProductFlow_GuardedWriter''\) AND state=''D''\)\s+DENY VIEW ANY DATABASE/,
  );
  assert.match(script, /is_disabled=1\)\s+ALTER LOGIN \[ProductFlow_App\] ENABLE/);
});
