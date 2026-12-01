const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");

const root = join(__dirname, "..");
const config = "docs/database/prisma.execution.config.mjs";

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
