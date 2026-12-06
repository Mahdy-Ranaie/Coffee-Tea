const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { normalizeBusinessText } = require("../src/lib/business-text.mjs");

const root = resolve(__dirname, "..");
const mappingHash = "ae4d21e99b5d40dd315bc7cc68e0a8a4256040534855aca74d4bfdb8c3204f0b";
const tables = [
  ["products", null, "name", 5],
  ["product_categories", "code", "label", 5],
  ["product_variants", "sku", "name", 12],
  ["units", "code", "label", 4],
  ["menus", "code", "label_key", 0],
  ["trusted_actions", "code", "code", 49],
  ["permissions", "code", "label", 39],
  ["roles", "code", "label", 4],
  ["account_types", "code", "code", 2],
  ["menu_types", "code", "name", 3],
  ["permission_types", "code", "name", 7],
  ["price_lists", "code", "code", 2],
];
const manifests = [
  "ssms/DB-EXEC-001-CHECKSUMS.json",
  "ssms/guarded/ADR26-CHECKSUMS.json",
  "DB-R06-CORRECTIONS-CHECKSUMS.json",
  "ssms/multilingual/CHECKSUMS.json",
  "ssms/multilingual-role-writes/CHECKSUMS.json",
];

/** Reads the approved artifact bytes and stops generation on drift. */
function verifiedFile(path, hash) {
  const contents = readFileSync(resolve(root, path));
  if (createHash("sha256").update(contents).digest("hex") !== hash) {
    throw new Error(`Checksum mismatch for ${path}`);
  }
  return contents;
}

/** Builds history tuples from the four checksum-verified local migrations. */
function historyValues() {
  return manifests
    .flatMap((name) => {
      const { files } = JSON.parse(readFileSync(resolve(root, "docs/database", name), "utf8"));
      for (const { path, sha256 } of files) verifiedFile(path, sha256);
      return files.filter(({ path }) => path.endsWith("/migration.sql"));
    })
    .map(({ path, sha256 }) => `(N'${path.split("/").at(-2)}',N'${sha256}')`)
    .join(",\n");
}

/** Checks a full table against its pinned mapping. After update, also checks both title values. */
function checkTable([name, code, label], populated) {
  const source = `dbo.[${name}]`;
  const mapping = `SELECT * FROM @mapping WHERE table_name=N'${name}'`;
  const business = code
    ? `OR m.code IS NULL OR s.[${code}] IS NULL
         OR CONVERT(varbinary(max),s.[${code}]) <> CONVERT(varbinary(max),m.code)
         OR DATALENGTH(s.[${code}]) <> DATALENGTH(m.code)`
    : "OR m.code IS NOT NULL";
  const titles = populated
    ? `OR s.title_fa IS NULL OR s.title_en IS NULL
         OR CONVERT(varbinary(max),s.title_fa) <> CONVERT(varbinary(max),m.title_fa)
         OR CONVERT(varbinary(max),s.title_en) <> CONVERT(varbinary(max),m.title_en)
         OR DATALENGTH(s.title_fa) <> DATALENGTH(m.title_fa)
         OR DATALENGTH(s.title_en) <> DATALENGTH(m.title_en)`
    : "OR s.title_fa IS NOT NULL OR s.title_en IS NOT NULL";
  return `IF EXISTS (
    SELECT 1 FROM ${source} s WITH (UPDLOCK,HOLDLOCK)
    FULL JOIN (${mapping}) m ON m.id=s.id
    WHERE s.id IS NULL OR m.id IS NULL OR s.[${label}] IS NULL
       OR CONVERT(varbinary(max),s.[${label}]) <> CONVERT(varbinary(max),m.original)
       OR DATALENGTH(s.[${label}]) <> DATALENGTH(m.original)
       ${business}
       ${titles}
) THROW 51530, '${populated ? "Post-update mismatch" : "Source drift or populated title"}: ${name}.', 1;`;
}

/** Generates the SQLCMD batch without opening a connection or modifying the mapping. */
function ownerBatch() {
  const bytes = verifiedFile("docs/database/MULTILINGUAL-DATA-001-MAPPING.json", mappingHash);
  const { rows } = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const counts = Object.fromEntries(tables.map(([name, , , count]) => [name, count]));
  if (
    rows.length !== 132 ||
    tables.some(([name, , , count]) => rows.filter(({ table }) => table === name).length !== count)
  ) {
    throw new Error("Unexpected per-table mapping counts.");
  }
  for (const { table, id, titleFa, titleEn } of rows) {
    if (
      [titleFa, titleEn].some(
        (value) => typeof value !== "string" || value !== normalizeBusinessText(value),
      )
    ) {
      throw new Error(`Noncanonical title in approved mapping for ${table} ID ${id}.`);
    }
  }
  const payload = Buffer.from(JSON.stringify(rows), "utf16le").toString("hex");
  const updates = tables
    .filter(([, , , count]) => count > 0)
    .map(
      ([name, , , count]) =>
        `UPDATE s SET title_fa=m.title_fa,title_en=m.title_en
    FROM dbo.[${name}] s JOIN @mapping m ON m.id=s.id AND m.table_name=N'${name}'
    WHERE s.title_fa IS NULL AND s.title_en IS NULL;
    IF @@ROWCOUNT <> ${count} THROW 51531, 'Population count mismatch: ${name}.', 1;`,
    );
  return `:ON ERROR EXIT
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')),N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\\MYSQL'
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0) <> 1 OR SUSER_SNAME() <> ORIGINAL_LOGIN()
   OR ORIGINAL_LOGIN() COLLATE Latin1_General_100_BIN2 <> N'sa' OR @@TRANCOUNT <> 0
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID AND net_transport=N'Shared memory')
    THROW 51530, 'Use the verified isolated Shared Memory owner session.', 1;
BEGIN TRY
    SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
    BEGIN TRANSACTION;
    IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations WITH (HOLDLOCK)) <> 4 OR EXISTS (
        SELECT 1 FROM (VALUES ${historyValues()}) expected(name,checksum)
        WHERE NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations WITH (HOLDLOCK)
            WHERE migration_name COLLATE Latin1_General_100_BIN2=expected.name COLLATE Latin1_General_100_BIN2
              AND checksum COLLATE Latin1_General_100_BIN2=expected.checksum COLLATE Latin1_General_100_BIN2
              AND finished_at IS NOT NULL AND rolled_back_at IS NULL)
    ) THROW 51530, 'Expected exactly four completed migration rows with approved hashes.', 1;
    EXEC guarded.LockBoundary 1;
    IF (SELECT COUNT(*) FROM sys.parameters WHERE object_id=OBJECT_ID(N'guarded.CreateRole',N'P')) <> 14
       OR (SELECT COUNT(*) FROM sys.parameters WHERE object_id=OBJECT_ID(N'guarded.EditRoleMetadata',N'P')) <> 21
        THROW 51530, 'Complete ML-EXEC-02 and its acceptance probes before population.', 1;
    IF EXISTS (
        SELECT 1 FROM sys.triggers WHERE is_disabled=0 AND parent_id IN (
            ${[...tables.map(([name]) => name), "authorization_audit"].map((name) => `OBJECT_ID(N'dbo.${name}')`).join(", ")}
        )
    ) THROW 51530, 'Unexpected enabled trigger on a population target.', 1;
    DECLARE @mapping table (
        table_name sysname NOT NULL, id int NOT NULL, code nvarchar(max) NULL, original nvarchar(max) NOT NULL,
        title_fa nvarchar(max) NOT NULL, title_en nvarchar(max) NOT NULL, PRIMARY KEY (table_name,id)
    );
    INSERT @mapping
    SELECT table_name,id,code,original,title_fa,title_en
    FROM OPENJSON(CONVERT(nvarchar(max),0x${payload}))
    WITH (table_name sysname '$.table', id int, code nvarchar(max), original nvarchar(max) '$.existingValue',
          title_fa nvarchar(max) '$.titleFa', title_en nvarchar(max) '$.titleEn');
    IF @@ROWCOUNT <> 132 OR EXISTS (
        SELECT 1 FROM @mapping WHERE DATALENGTH(title_fa) NOT BETWEEN 2 AND 320
           OR DATALENGTH(title_en) NOT BETWEEN 2 AND 320
    ) THROW 51530, 'Unexpected mapping size or title length.', 1;
    ${tables.map((table) => checkTable(table, false)).join("\n    ")}
    ${updates.join("\n    ")}
    ${tables.map((table) => checkTable(table, true)).join("\n    ")}
    INSERT dbo.authorization_audit (action_code,outcome,occurred_at,safe_delta)
    SELECT N'database.multilingualTitlePopulation',N'applied',SYSUTCDATETIME(),
        (SELECT ORIGINAL_LOGIN() AS executionLogin, DB_NAME() AS targetDatabase,
             N'${mappingHash}' AS mappingSha256, 132 AS affectedRows, 264 AS titleValues,
             JSON_QUERY(N'${JSON.stringify(counts)}') AS tableCounts
         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    IF @@ROWCOUNT <> 1 THROW 51532, 'Population audit failed to reconcile.', 1;
    DECLARE @audit_id int=CONVERT(int,SCOPE_IDENTITY());
    COMMIT TRANSACTION;
    SELECT 132 AS populated_rows,264 AS populated_values,@audit_id AS audit_id,ORIGINAL_LOGIN() AS execution_login;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
`;
}

process.stdout.write(ownerBatch());
