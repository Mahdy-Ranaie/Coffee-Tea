const { readFileSync, writeFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { join } = require("node:path");
const { developmentTargetGuard } = require("./db001-development-target.cjs");

const root = join(__dirname, "..");
const folder = "docs/database/ssms/";
const migration = "docs/database/migrations/20261201000100_db001_initial/migration.sql";
const read = (file) => readFileSync(join(root, file));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const literal = (value) => "N'" + value.replaceAll("'", "''") + "'";
const identifiers = (list) => [...list.matchAll(/\[(\w+)\]/g)].map(([, name]) => name);

/**
 * Parses the frozen migration's generated statement shapes for independent catalog and row checks.
 * TODO: Fake Data - Replace with SQL Server persistence using Prisma.
 */
function review(sql) {
  const columns = [];
  const definitions = [];
  const indexes = [];
  const foreignKeys = [];
  const fixtures = new Map();
  for (const [, table, body] of sql.matchAll(/^CREATE TABLE dbo\.\[(\w+)\] \(\n([\s\S]*?)^\);/gm)) {
    fixtures.set(table, []);
    let ordinal = 0;
    for (const line of body.trimEnd().split("\n")) {
      const pk = line.match(/^  CONSTRAINT \[(\w+)\] PRIMARY KEY CLUSTERED \(\[(\w+)\]\)$/);
      if (pk) {
        indexes.push({ table, name: pk[1], kind: 1, primary: 1, unique: 1, keys: pk[2] + " ASC" });
        continue;
      }
      const match = line.match(
        /^  \[(\w+)\] (\w+)(?:\(([^)]+)\))?(?: COLLATE (\w+))?( IDENTITY\(1,1\))? (NOT NULL|NULL)(?: CONSTRAINT \[(\w+)\] DEFAULT \(([^)]+)\))?,$/,
      );
      if (!match) throw Error("Unrecognized column: " + line);
      const [, name, rawType, args, collation, identity, nullable, defaultName, expression] = match;
      const type = rawType.toLowerCase();
      const [precision, scale] = (args ?? "").split(",");
      const length =
        type === "nvarchar"
          ? args === "MAX"
            ? -1
            : Number(args) * 2
          : type === "binary"
            ? Number(args)
            : null;
      columns.push({
        table,
        name,
        ordinal: ++ordinal,
        type,
        length,
        precision: type === "decimal" ? Number(precision) : null,
        scale: type === "decimal" ? Number(scale) : type === "datetime2" ? 7 : null,
        collation: collation ?? (type === "nvarchar" ? "Latin1_General_100_CI_AS_SC" : null),
        identity: Number(Boolean(identity)),
        nullable: Number(nullable === "NULL"),
      });
      if (defaultName)
        definitions.push({ table, name: defaultName, column: name, kind: "DEFAULT", expression });
    }
  }
  for (const [, table, name, column, target, key] of sql.matchAll(
    /^ALTER TABLE dbo\.\[(\w+)\] WITH CHECK ADD CONSTRAINT \[(\w+)\] FOREIGN KEY \(\[(\w+)\]\) REFERENCES dbo\.\[(\w+)\] \(\[(\w+)\]\) ON DELETE NO ACTION ON UPDATE NO ACTION;/gm,
  ))
    foreignKeys.push({ table, name, column, target, key });
  for (const [, table, name, expression] of sql.matchAll(
    /^ALTER TABLE dbo\.\[(\w+)\] WITH CHECK ADD CONSTRAINT \[(\w+)\] CHECK \((.*)\);$/gm,
  ))
    definitions.push({ table, name, kind: "CHECK", expression });
  for (const [, unique, name, table, keys, filter] of sql.matchAll(
    /^CREATE (UNIQUE )?NONCLUSTERED INDEX \[(\w+)\] ON dbo\.\[(\w+)\] \(([^)]+)\)(?: WHERE (.*))?;$/gm,
  )) {
    indexes.push({
      table,
      name,
      kind: 2,
      primary: 0,
      unique: Number(Boolean(unique)),
      keys: keys
        .split(", ")
        .map((key) => identifiers(key)[0] + (key.endsWith(" DESC") ? " DESC" : " ASC"))
        .join(", "),
      filtered: Number(Boolean(filter)),
    });
    if (filter) definitions.push({ table, name, kind: "FILTER", expression: filter });
  }
  for (const [, table, fields, values] of sql.matchAll(
    /^INSERT INTO dbo\.\[(\w+)\] \(([^)]+)\) VALUES \((.*)\);$/gm,
  )) {
    const names = identifiers(fields);
    // Commas inside quoted fixture strings and parenthesized expressions are part of the value.
    const entries = [
      ...values.matchAll(
        /(?:N?'(?:[^']|'')*'|[A-Za-z_][\w.:]*\((?:N?'(?:[^']|'')*'|\((?:[^()]*)\)|[^()'])*\)(?: \/ 1000)?|@seed_utc|NULL|-?\d+)(?:, |$)/g,
      ),
    ].map(([value]) => value.replace(/, $/, ""));
    const id = Number(entries[names.indexOf("id")]);
    if (
      entries.length !== names.length ||
      entries.join(", ") !== values ||
      !Number.isInteger(id) ||
      id < 1
    )
      throw Error("Seed parse mismatch: " + table);
    fixtures.get(table).push({ names, entries, id });
  }
  const count = (kind) => definitions.filter((entry) => entry.kind === kind).length;
  const rows = [...fixtures.values()].reduce((sum, records) => sum + records.length, 0);
  if (
    fixtures.size !== 41 ||
    foreignKeys.length !== 72 ||
    indexes.length !== 159 ||
    count("CHECK") !== 79 ||
    count("DEFAULT") !== 16 ||
    count("FILTER") !== 9 ||
    rows !== 413
  )
    throw Error("Unexpected physical or seed inventory.");
  return { columns, definitions, indexes, foreignKeys, fixtures };
}

/** Produces catalog comparisons and inspectable constraint expressions without issuing database writes. */
function schemaChecks({ columns, definitions, indexes, foreignKeys }) {
  return [
    "DECLARE @cols nvarchar(max) = " + literal(JSON.stringify(columns)) + ";",
    "DECLARE @fks nvarchar(max) = " + literal(JSON.stringify(foreignKeys)) + ";",
    "DECLARE @ix nvarchar(max) = " + literal(JSON.stringify(indexes)) + ";",
    "DECLARE @defs nvarchar(max) = " + literal(JSON.stringify(definitions)) + ";",
    `IF EXISTS (
  SELECT 1 FROM OPENJSON(@cols) WITH (
    [table] sysname, name sysname, ordinal int, [type] sysname, length int,
    [precision] int, [scale] int, [collation] sysname, [identity] bit, nullable bit
  ) e
  LEFT JOIN sys.tables t ON t.schema_id = SCHEMA_ID(N'dbo') AND t.name = e.[table]
  LEFT JOIN sys.columns c ON c.object_id = t.object_id AND c.name = e.name
  LEFT JOIN sys.types y ON y.user_type_id = c.user_type_id
  WHERE c.column_id IS NULL OR c.column_id <> e.ordinal OR y.name <> e.[type]
     OR (e.length IS NOT NULL AND c.max_length <> e.length)
     OR (e.[precision] IS NOT NULL AND c.precision <> e.[precision])
     OR (e.[scale] IS NOT NULL AND c.scale <> e.[scale])
     OR ISNULL(c.collation_name, N'') <> ISNULL(e.[collation], N'')
     OR c.is_identity <> e.[identity] OR c.is_nullable <> e.nullable OR c.is_computed <> 0
) OR (SELECT COUNT(*) FROM sys.columns c JOIN sys.tables t ON t.object_id = c.object_id
      WHERE t.schema_id = SCHEMA_ID(N'dbo')) <> ${columns.length}
  THROW 51120, 'Column definitions differ from the frozen migration.', 1;`,
    `IF EXISTS (
  SELECT 1 FROM OPENJSON(@fks) WITH (
    [table] sysname, name sysname, [column] sysname, target sysname, [key] sysname
  ) e
  WHERE NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys f
    JOIN sys.foreign_key_columns l ON l.constraint_object_id = f.object_id
    JOIN sys.columns c ON c.object_id = l.parent_object_id AND c.column_id = l.parent_column_id
    JOIN sys.columns r ON r.object_id = l.referenced_object_id AND r.column_id = l.referenced_column_id
    WHERE f.name = e.name AND OBJECT_SCHEMA_NAME(f.parent_object_id) = N'dbo'
      AND OBJECT_SCHEMA_NAME(f.referenced_object_id) = N'dbo'
      AND OBJECT_NAME(f.parent_object_id) = e.[table] AND c.name = e.[column]
      AND OBJECT_NAME(f.referenced_object_id) = e.target AND r.name = e.[key]
      AND c.system_type_id = TYPE_ID(N'int') AND r.system_type_id = TYPE_ID(N'int')
      AND f.is_disabled = 0 AND f.is_not_trusted = 0 AND f.is_not_for_replication = 0
      AND f.delete_referential_action = 0 AND f.update_referential_action = 0
  )
) OR (SELECT COUNT(*) FROM sys.foreign_key_columns) <> 72
  THROW 51121, 'Foreign key definitions differ from the frozen migration.', 1;`,
    `IF EXISTS (
  SELECT 1 FROM OPENJSON(@ix) WITH (
    [table] sysname, name sysname, kind int, [primary] bit, [unique] bit, [keys] nvarchar(500), filtered bit
  ) e
  LEFT JOIN sys.tables t ON t.schema_id = SCHEMA_ID(N'dbo') AND t.name = e.[table]
  LEFT JOIN sys.indexes i ON i.object_id = t.object_id AND i.name = e.name
  OUTER APPLY (
    SELECT STRING_AGG(CONVERT(nvarchar(max), c.name + CASE WHEN k.is_descending_key = 1 THEN N' DESC' ELSE N' ASC' END), N', ')
      WITHIN GROUP (ORDER BY k.key_ordinal) AS key_list
    FROM sys.index_columns k JOIN sys.columns c ON c.object_id = k.object_id AND c.column_id = k.column_id
    WHERE k.object_id = i.object_id AND k.index_id = i.index_id AND k.key_ordinal > 0
  ) a
  WHERE i.index_id IS NULL OR i.type <> e.kind OR i.is_primary_key <> e.[primary]
     OR i.is_unique <> e.[unique] OR i.has_filter <> ISNULL(e.filtered, 0)
     OR i.is_disabled <> 0 OR i.is_hypothetical <> 0 OR i.ignore_dup_key <> 0
     OR ISNULL(a.key_list, N'') <> e.[keys]
     OR EXISTS (SELECT 1 FROM sys.index_columns k WHERE k.object_id = i.object_id
         AND k.index_id = i.index_id AND k.is_included_column = 1)
) OR (SELECT COUNT(*) FROM sys.indexes i JOIN sys.tables t ON t.object_id = i.object_id
      WHERE t.schema_id = SCHEMA_ID(N'dbo') AND i.index_id > 0) <> 159
  THROW 51122, 'Primary key or index definitions differ from the frozen migration.', 1;`,
    `IF (SELECT COUNT(*) FROM sys.default_constraints) <> 16 OR
   (SELECT COUNT(*) FROM sys.check_constraints) <> 79 OR
   (SELECT COUNT(*) FROM sys.indexes WHERE has_filter = 1) <> 9
  THROW 51123, 'Supplemental constraint counts differ.', 1;`,
    `IF EXISTS (
  SELECT 1 FROM OPENJSON(@defs) WITH ([table] sysname, name sysname, [column] sysname, kind sysname) e
  JOIN sys.tables t ON t.schema_id = SCHEMA_ID(N'dbo') AND t.name = e.[table]
  LEFT JOIN sys.default_constraints d ON d.parent_object_id = t.object_id AND d.name = e.name
  LEFT JOIN sys.columns c ON c.object_id = t.object_id AND c.column_id = d.parent_column_id
  LEFT JOIN sys.check_constraints k ON k.parent_object_id = t.object_id AND k.name = e.name
  LEFT JOIN sys.indexes i ON i.object_id = t.object_id AND i.name = e.name
  WHERE (e.kind = N'DEFAULT' AND (d.definition IS NULL OR c.name <> e.[column]))
     OR (e.kind = N'CHECK' AND (k.definition IS NULL OR k.is_disabled = 1 OR k.is_not_trusted = 1 OR k.is_not_for_replication = 1))
     OR (e.kind = N'FILTER' AND i.filter_definition IS NULL)
) THROW 51124, 'A named default, trusted check or filtered predicate is missing.', 1;`,
    `-- Catalog text is engine-formatted. Compare the expressions in this result before acceptance.
SELECT e.kind, e.[table], e.name, e.expression AS expected_expression,
       COALESCE(d.definition, k.definition, i.filter_definition) AS actual_expression
FROM OPENJSON(@defs) WITH ([table] sysname, name sysname, kind sysname, expression nvarchar(max)) e
JOIN sys.tables t ON t.schema_id = SCHEMA_ID(N'dbo') AND t.name = e.[table]
LEFT JOIN sys.default_constraints d ON d.parent_object_id = t.object_id AND d.name = e.name
LEFT JOIN sys.check_constraints k ON k.parent_object_id = t.object_id AND k.name = e.name
LEFT JOIN sys.indexes i ON i.object_id = t.object_id AND i.name = e.name
ORDER BY e.kind, e.[table], e.name;`,
  ];
}

/** Reconciles every seed row and reports the next identity without allocating one. */
function fixtureChecks({ columns, definitions, fixtures }) {
  const checks = [
    "DECLARE @seed_utc datetime2 = (SELECT occurred_at FROM dbo.authorization_audit WHERE id = 1 AND action_code = N'database.fixtureInitialization');",
    "IF @seed_utc IS NULL THROW 51125, 'Missing bootstrap audit timestamp.', 1;",
  ];
  const identities = [];
  for (const [table, records] of fixtures) {
    const tableColumns = columns.filter((column) => column.table === table);
    const defaults = new Map(
      definitions
        .filter((d) => d.table === table && d.kind === "DEFAULT")
        .map((d) => [d.column, d.expression]),
    );
    const max = records.length ? Math.max(...records.map(({ id }) => id)) : null;
    identities.push({ table, max });
    checks.push(
      "IF (SELECT COUNT_BIG(*) FROM dbo.[" +
        table +
        "]) <> " +
        records.length +
        " THROW 51126, 'Unexpected row count: " +
        table +
        ".', 1;",
    );
    for (const { names, entries, id } of records) {
      const values = new Map(names.map((name, i) => [name, entries[i]]));
      const predicates = tableColumns.map(({ name, type, precision, scale, nullable }) => {
        const col = "[" + name + "]";
        const value = values.get(name) ?? defaults.get(name) ?? (nullable ? "NULL" : undefined);
        if (value === undefined)
          throw Error("Missing required fixture column " + table + "." + name);
        if (value === "NULL") return col + " IS NULL";
        if (type === "nvarchar")
          return "CONVERT(varbinary(max), " + col + ") = CONVERT(varbinary(max), " + value + ")";
        if (type === "decimal")
          return col + " = CONVERT(decimal(" + precision + "," + scale + "), " + value + ")";
        if (type === "datetime2" && value.startsWith("N'"))
          return col + " = CONVERT(datetime2(7), " + value + ", 126)";
        return col + " = " + value;
      });
      checks.push(
        "IF NOT EXISTS (SELECT 1 FROM dbo.[" +
          table +
          "] WHERE " +
          predicates.join(" AND ") +
          ") THROW 51127, 'Seed row differs: " +
          table +
          "." +
          id +
          ".', 1;",
      );
    }
  }
  checks.push(
    "DECLARE @ids nvarchar(max) = " + literal(JSON.stringify(identities)) + ";",
    `IF EXISTS (
  SELECT 1 FROM OPENJSON(@ids) WITH ([table] sysname, [max] int) e
  LEFT JOIN sys.tables t ON t.schema_id = SCHEMA_ID(N'dbo') AND t.name = e.[table]
  LEFT JOIN sys.identity_columns c ON c.object_id = t.object_id AND c.name = N'id'
  WHERE c.name IS NULL OR CONVERT(int, c.seed_value) <> 1 OR CONVERT(int, c.increment_value) <> 1
     OR c.is_not_for_replication <> 0 OR c.system_type_id <> TYPE_ID(N'int')
     OR ISNULL(CONVERT(bigint, c.last_value), -1) <> ISNULL(CONVERT(bigint, e.[max]), -1)
) THROW 51128, 'Fresh identity state differs from the seed baseline.', 1;`,
    `SELECT [table], [max] AS expected_last_identity,
       COALESCE(CONVERT(bigint, [max]) + 1, 1) AS expected_next_identity
FROM OPENJSON(@ids) WITH ([table] sysname, [max] int) ORDER BY [table];
SELECT 41 AS application_tables, 41 AS identity_primary_keys, 72 AS foreign_keys,
       16 AS defaults_to_review, 79 AS checks_to_review, 9 AS filters_to_review,
       413 AS matched_seed_rows;`,
  );
  return checks;
}

const expectedBaseline = "00ff8975008cb4bf70def78383e9ba8273cf9a25";
const frozen = {
  [migration]: "bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab",
};
const frozenBytes = read(migration);
if (digest(frozenBytes) !== frozen[migration])
  throw Error("The approved migration bytes have changed.");
const inventory = review(frozenBytes.toString("utf8"));
const preflight = folder + "00-check-instance.sql";
const preflightSql = `-- Generated by scripts/prepare-db001-execution.cjs. Run only after separate execution approval.
USE [master];
SET NOCOUNT ON;

${developmentTargetGuard(51100)}
IF NOT EXISTS (
  SELECT 1 FROM sys.fn_helpcollations() WHERE name = N'Latin1_General_100_CI_AS_SC'
) OR NOT EXISTS (
  SELECT 1 FROM sys.fn_helpcollations() WHERE name = N'Latin1_General_100_BIN2'
)
  THROW 51101, 'Required collations are unavailable.', 1;
IF COALESCE(HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW ANY DATABASE'), 0) <> 1
  THROW 51102, 'Insufficient permission to verify target absence.', 1;
IF DB_ID(N'ProductFlow_Dev') IS NOT NULL
  THROW 51103, 'ProductFlow_Dev already exists. Stop for review.', 1;
IF COALESCE(HAS_PERMS_BY_NAME(NULL, NULL, 'CREATE ANY DATABASE'), 0) <> 1
   AND COALESCE(HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'CREATE DATABASE'), 0) <> 1
  THROW 51104, 'The deployment identity cannot create the database.', 1;

SELECT SERVERPROPERTY('ServerName') AS instance_name,
       SERVERPROPERTY('ProductVersion') AS product_version,
       SERVERPROPERTY('Edition') AS edition,
       SERVERPROPERTY('InstanceDefaultDataPath') AS default_data_path,
       SERVERPROPERTY('InstanceDefaultLogPath') AS default_log_path,
       ORIGINAL_LOGIN() AS operator_login,
       DB_ID(N'ProductFlow_Dev') AS target_database_id;
`;
const supplemental = folder + "04-verify-physical-and-seed.sql";
const sql = [
  "-- Generated by scripts/prepare-db001-execution.cjs. Run only after separate execution approval.",
  "-- Review the returned expression pairs manually before accepting the baseline.",
  "USE [ProductFlow_Dev];",
  "SET NOCOUNT ON;",
  developmentTargetGuard(51130),
  "IF DB_NAME() <> N'ProductFlow_Dev' THROW 51129, 'Unexpected database.', 1;",
  "IF CONVERT(nvarchar(128), DATABASEPROPERTYEX(DB_NAME(), 'Collation')) <> N'Latin1_General_100_CI_AS_SC' THROW 51131, 'Unexpected default collation.', 1;",
  "IF (SELECT compatibility_level FROM sys.databases WHERE database_id = DB_ID()) <> 160 THROW 51132, 'Expected compatibility level 160.', 1;",
  "IF COALESCE(HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'VIEW DEFINITION'), 0) <> 1 THROW 51133, 'VIEW DEFINITION is required for catalog verification.', 1;",
  "IF OBJECT_ID(N'dbo._prisma_migrations', N'U') IS NOT NULL THROW 51134, 'Run the baseline checks before registering migration history.', 1;",
  ...schemaChecks(inventory),
  ...fixtureChecks(inventory),
  "",
].join("\n");

const output = new Map([
  [preflight, preflightSql],
  [supplemental, sql],
]);
const manifest = {
  baseline: expectedBaseline,
  algorithm: "SHA-256",
  files: [
    folder + "00-check-instance.sql",
    folder + "01-create-development-database.sql",
    migration,
    folder + "03-verify-clean-baseline.sql",
    supplemental,
    "docs/database/migrations/migration_lock.toml",
    "docs/database/prisma.execution.config.mjs",
  ].map((path) => ({ path, sha256: digest(output.get(path) ?? read(path)) })),
};
output.set(folder + "DB-EXEC-001-CHECKSUMS.json", JSON.stringify(manifest, null, 2) + "\n");
for (const [path, content] of output) {
  if (process.argv.includes("--check")) {
    if (!read(path).equals(Buffer.from(content))) throw Error("Execution artifact drift: " + path);
  } else writeFileSync(join(root, path), content);
}
console.log("Verified frozen migration bytes and reconciled 41 tables, 72 FKs, and 413 seed rows.");
