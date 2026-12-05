const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const { applyBootstrap, selectBootstrapRows } = require("./bootstrap-isolated-credentials.cjs");
const accounts = require("../data/mock/users.json");
const policy = require("../src/infrastructure/authentication/password-policy.json");

const hash =
  `$argon2id$v=19$m=${policy.memoryCost},t=${policy.timeCost},p=${policy.parallelism}$` +
  "a".repeat(22) +
  "$" +
  "b".repeat(43);
const fixture = () => ({
  generation: "2bfe0300-10e6-40c3-9919-18dc1983316e",
  credentials: accounts
    .filter(({ status }) => status !== "PENDING_ACTIVATION")
    .map(({ id, mobile }) => ({ id, mobile, hash })),
});

test("F01 selects active synthetic accounts and rejects invalid identities and plaintext", () => {
  const file = fixture();
  assert.deepEqual(
    selectBootstrapRows(file).map(({ id }) => id),
    accounts.filter(({ status }) => status === "ACTIVE").map(({ id }) => id),
  );
  assert.throws(
    () => selectBootstrapRows({ ...file, credentials: [...file.credentials, file.credentials[0]] }),
    /mapping/,
  );
  assert.throws(
    () => selectBootstrapRows({ ...file, credentials: file.credentials.slice(1) }),
    /Incomplete/,
  );
  assert.throws(
    () =>
      selectBootstrapRows({ ...file, credentials: [{ ...file.credentials[0], mobile: "+1000" }] }),
    /mapping/,
  );
  assert.throws(
    () =>
      selectBootstrapRows({
        ...file,
        credentials: [{ ...file.credentials[0], hash: "plaintext" }],
      }),
    /Argon2id/,
  );
});

test("F01 uses an isolated serializable insert-only transaction with redacted audit", async () => {
  const payload = JSON.stringify(selectBootstrapRows(fixture()));
  const result = await applyBootstrap(
    {
      async $transaction(work, options) {
        assert.deepEqual(options, { isolationLevel: "Serializable" });
        return work({
          async $queryRaw(parts, initial, guarded, bound) {
            const sql = parts.join("?");
            assert.match(sql, /ProductFlow_Dev_ADR26_Isolated/);
            assert.match(sql, /ORIGINAL_LOGIN\(\)/);
            assert.match(sql, /EXEC guarded\.LockBoundary 1/);
            assert.match(sql, /guarded\.EligibleAccount/);
            assert.match(sql, /WHERE NOT EXISTS \(SELECT 1 FROM dbo\.account_credentials/);
            assert.doesNotMatch(sql, /UPDATE dbo\.account_credentials/);
            assert.match(sql, /INSERT dbo\.authentication_audit/);
            assert.match(initial, /^[a-f0-9]{64}$/);
            assert.match(guarded, /^[a-f0-9]{64}$/);
            assert.equal(bound, payload);
            assert.ok(!sql.includes(hash));
            return [{ candidates: 13, eligible: 13, inserted: 0 }];
          },
        });
      },
    },
    payload,
  );
  assert.deepEqual(result, { candidates: 13, eligible: 13, inserted: 0 });
});

test("F02 changes only the ineligible refresh branch in a separate checksummed migration", () => {
  const root = join(__dirname, "..");
  const applied = readFileSync(
    join(root, "docs/database/migrations/20261202000100_adr26_guarded_writes/migration.sql"),
    "utf8",
  );
  const manifest = require("../docs/database/DB-R06-CORRECTIONS-CHECKSUMS.json");
  const entry = manifest.files.find(({ path }) => path.endsWith("/migration.sql"));
  const sql = readFileSync(join(root, entry.path), "utf8");
  const original = applied.match(/CREATE PROCEDURE guarded\.RotateRefresh[\s\S]*?\nGO\n/)[0];
  const revised = sql.match(/ALTER PROCEDURE guarded\.RotateRefresh[\s\S]*?\nGO\n/)[0];
  const branch =
    /        ELSE\n        BEGIN\n            UPDATE dbo\.auth_sessions SET revoked_at = @now\n            WHERE id = @session AND user_id = @owner AND revoked_at IS NULL;\n            INSERT dbo\.authentication_audit \(user_id,event,outcome,reason,occurred_at\)\n            VALUES \(@owner,N'session\.revoke',N'success',NULL,@now\);\n        END;/;
  assert.match(revised, branch);
  assert.equal(
    revised
      .replace(/^ALTER /, "CREATE ")
      .replace(new RegExp("        END\\n" + branch.source), "        END;"),
    original,
  );
  assert.match(sql, /BEGIN TRANSACTION;\nGO\nALTER PROCEDURE/);
  assert.match(sql, /IF XACT_STATE\(\) <> 1 OR @@TRANCOUNT <> 1[\s\S]*COMMIT TRANSACTION;/);
  for (const artifact of manifest.files) {
    assert.equal(
      createHash("sha256")
        .update(readFileSync(join(root, artifact.path)))
        .digest("hex"),
      artifact.sha256,
    );
  }
});
