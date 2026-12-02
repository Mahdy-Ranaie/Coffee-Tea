const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");

const root = join(__dirname, "..");
const config = "docs/database/prisma.execution.config.mjs";

test("Prisma 7.8.0 uses the mssql migration lock and sqlserver datasource provider", () => {
  const lock = readFileSync(join(root, "docs/database/migrations/migration_lock.toml"), "utf8");
  const schema = readFileSync(join(root, "docs/database/schema.prisma"), "utf8");
  assert.equal(lock.trim(), 'provider = "mssql"');
  assert.match(schema, /^datasource db \{\r?\n\s*provider\s*=\s*"sqlserver"\s*\}/m);
});

test("all five SQL entry points require the approved 2022 editions and instance", () => {
  const { files } = JSON.parse(
    readFileSync(join(root, "docs/database/ssms/DB-EXEC-001-CHECKSUMS.json"), "utf8"),
  );
  const sqlFiles = files.filter(({ path }) => path.endsWith(".sql"));
  assert.equal(sqlFiles.length, 5);
  for (const { path } of sqlFiles) {
    const sql = readFileSync(join(root, path), "utf8");
    assert.match(
      sql,
      /COALESCE\(TRY_CONVERT\(int, SERVERPROPERTY\('ProductMajorVersion'\)\), 0\) <> 16/,
      path,
    );
    assert.match(
      sql,
      /COALESCE\(TRY_CONVERT\(bigint, SERVERPROPERTY\('EditionID'\)\), 0\) NOT IN \(-2117995310, 1804890536, 1872460670\)/,
      path,
    );
    assert.match(
      sql,
      /COALESCE\(CONVERT\(nvarchar\(128\), SERVERPROPERTY\('ServerName'\)\), N''\) COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\\MYSQL'/,
      path,
    );
    assert.doesNotMatch(sql, /\b(?:Temp01|Test01)\b/i, path);
  }
});

test("checks frozen artifacts and emits one read-only probe per physical seed row", () => {
  const result = execFileSync(
    process.execPath,
    ["scripts/prepare-db001-execution.cjs", "--check"],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  assert.match(result, /41 tables, 72 FKs, and 413 seed rows/);
  const sql = readFileSync(
    join(root, "docs/database/ssms/04-verify-physical-and-seed.sql"),
    "utf8",
  );
  assert.equal([...sql.matchAll(/THROW 51127,/g)].length, 413);
  assert.match(sql, /hierarchyid/);
  assert.match(sql, /expected_expression/);
  assert.match(sql, /expected_next_identity/);
  assert.doesNotMatch(sql, /^\s*(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE|EXEC|DBCC)\s/im);
});

test("Prisma execution configuration requires an explicitly supplied SQL Server URL", () => {
  const env = { ...process.env };
  delete env.PRODUCT_FLOW_DB_EXEC_URL;
  const result = spawnSync(process.execPath, [config], { cwd: root, env, encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Set PRODUCT_FLOW_DB_EXEC_URL/);
});
