const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { PrismaMssql } = require("@prisma/adapter-mssql");
const { selectBootstrapRows } = require("./bootstrap-isolated-credentials.cjs");
const frozen = require("../docs/database/ssms/DB-EXEC-001-CHECKSUMS.json");
const additive = require("../docs/database/ssms/guarded/ADR26-CHECKSUMS.json");
const corrections = require("../docs/database/DB-R06-CORRECTIONS-CHECKSUMS.json");

const root = join(__dirname, "..");
const target = "ProductFlow_Dev";

/** Parses the same narrowly scoped JDBC format as the owner reconciliation script. */
function ownerConfig(environment) {
  const url = environment.PRODUCT_FLOW_DB_EXEC_URL ?? "";
  const match =
    /^sqlserver:\/\/c23018\\MYSQL;database=ProductFlow_Dev;schema=dbo;user=([\w.@-]+);password=\{([^{}\r\n]+)\};encrypt=true;trustServerCertificate=false$/.exec(
      url,
    );
  if (!match) throw new Error("An exact primary owner JDBC setting is required.");
  const ca = environment.PRODUCT_FLOW_DB_CA_FILE;
  return {
    server: "c23018",
    user: match[1],
    password: match[2],
    database: target,
    options: {
      instanceName: "MYSQL",
      encrypt: true,
      trustServerCertificate: false,
      ...(ca ? { cryptoCredentialsDetails: { ca: readFileSync(ca) } } : {}),
    },
  };
}

/** Checks immutable execution inputs before opening a database session. */
function approvedHashes() {
  for (const { path, sha256 } of [...frozen.files, ...additive.files, ...corrections.files]) {
    if (
      createHash("sha256")
        .update(readFileSync(join(root, path)))
        .digest("hex") !== sha256
    ) {
      throw new Error("An approved execution hash differs.");
    }
  }
  return [frozen, additive].map(
    ({ files }) => files.find(({ path }) => path.endsWith("/migration.sql")).sha256,
  );
}

/** Inserts missing eligible verifiers and their audit records in the same transaction. */
async function enroll(client, payload, [initialHash, guardedHash]) {
  return client.$transaction(
    async (transaction) => {
      const [report] = await transaction.$queryRaw`
      SET NOCOUNT ON;
      SET XACT_ABORT ON;
      IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'
        OR ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\\MYSQL'
        OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0) <> 1 OR SUSER_SNAME() <> ORIGINAL_LOGIN()
        OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections
          WHERE session_id=@@SPID AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
        THROW 51420, 'Use the approved primary owner TCP session.', 1;
      IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations) <> 2
        OR NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations
          WHERE migration_name COLLATE Latin1_General_100_BIN2=N'20261201000100_db001_initial'
            AND checksum COLLATE Latin1_General_100_BIN2=${initialHash}
            AND finished_at IS NOT NULL AND rolled_back_at IS NULL)
        OR NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations
          WHERE migration_name COLLATE Latin1_General_100_BIN2=N'20261202000100_adr26_guarded_writes'
            AND checksum COLLATE Latin1_General_100_BIN2=${guardedHash}
            AND finished_at IS NOT NULL AND rolled_back_at IS NULL)
        THROW 51421, 'Expected exactly two reconciled migrations before enrollment.', 1;
      EXEC guarded.LockBoundary 1;
      DECLARE @now datetime2(7)=SYSUTCDATETIME();
      DECLARE @input table (id int PRIMARY KEY,mobile nvarchar(16),hash nvarchar(512));
      INSERT @input SELECT id,mobile,hash FROM OPENJSON(${payload})
        WITH (id int,mobile nvarchar(16),hash nvarchar(512));
      IF EXISTS (SELECT 1 FROM @input s LEFT JOIN dbo.users u ON u.id=s.id
        WHERE u.id IS NULL OR u.mobile COLLATE Latin1_General_100_BIN2 <> s.mobile COLLATE Latin1_General_100_BIN2)
        THROW 51422, 'Live account identity differs from the synthetic inventory.', 1;
      DECLARE @inserted table (id int PRIMARY KEY);
      INSERT dbo.account_credentials (user_id,hash,updated_at,version)
        OUTPUT inserted.user_id INTO @inserted
        SELECT e.id,s.hash,@now,0 FROM @input s
        JOIN dbo.users u ON u.id=s.id AND u.verified_mobile_at IS NOT NULL
        CROSS APPLY guarded.EligibleAccount(s.id,@now) e
        WHERE NOT EXISTS (SELECT 1 FROM dbo.account_credentials c WITH (UPDLOCK,HOLDLOCK) WHERE c.user_id=s.id);
      INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at)
        SELECT id,N'credential.bootstrap',N'success',NULL,@now FROM @inserted;
      DECLARE @audited int=@@ROWCOUNT;
      SELECT (SELECT COUNT(*) FROM @input) AS candidates,
             (SELECT COUNT(*) FROM @inserted) AS inserted, @audited AS audited;
    `;
      if (
        !report ||
        !Number.isInteger(report.inserted) ||
        !Number.isInteger(report.candidates) ||
        report.inserted < 0 ||
        report.inserted > report.candidates ||
        report.audited !== report.inserted
      ) {
        throw new Error("Enrollment and audit counts did not reconcile.");
      }
      return report;
    },
    { isolationLevel: "Serializable" },
  );
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Enrolls only vetted synthetic hashes after the primary baseline is backed up and ADR-26 is reconciled. */
async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== "--apply-primary") {
    throw new Error("Explicit primary enrollment selection is required.");
  }
  const hashes = approvedHashes();
  const inventory = JSON.parse(
    readFileSync(join(root, "data/local/synthetic-password-hashes.json"), "utf8"),
  );
  const payload = JSON.stringify(selectBootstrapRows(inventory));
  const client = new PrismaClient({ adapter: new PrismaMssql(ownerConfig(process.env)) });
  try {
    console.log(
      "Primary synthetic credential enrollment completed",
      await enroll(client, payload, hashes),
    );
  } finally {
    await client.$disconnect();
  }
}

if (require.main === module) {
  main().catch(() => {
    console.error(
      "Primary synthetic credential enrollment stopped. Verify the approved target, preflight and history before retrying.",
    );
    process.exitCode = 1;
  });
}

module.exports = { ownerConfig, approvedHashes };
