const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { z } = require("zod");
const policy = require("../src/infrastructure/authentication/password-policy.json");
const seed = require("../data/mock/users.json");
const frozen = require("../docs/database/ssms/DB-EXEC-001-CHECKSUMS.json");
const additive = require("../docs/database/ssms/guarded/ADR26-CHECKSUMS.json");

const root = join(__dirname, "..");
const database = "ProductFlow_Dev_ADR26_Isolated";
const prefix = `$argon2id$v=19$m=${policy.memoryCost},t=${policy.timeCost},p=${policy.parallelism}$`;
const fileSchema = z.strictObject({
  generation: z.uuid(),
  credentials: z.array(
    z.strictObject({
      id: z.int().positive(),
      mobile: z.string(),
      hash: z
        .string()
        .startsWith(prefix)
        .refine((value) =>
          /^[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/.test(value.slice(prefix.length)),
        ),
    }),
  ),
});

/** Validates the complete existing hash inventory and selects only active synthetic seed accounts. */
function selectBootstrapRows(input) {
  const parsed = fileSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid synthetic Argon2id hash inventory.");
  const expected = new Map(
    seed
      .filter(({ status }) => status !== "PENDING_ACTIVATION")
      .map((account) => [account.id, account]),
  );
  const eligible = [];
  for (const row of parsed.data.credentials) {
    const account = expected.get(row.id);
    if (account?.mobile !== row.mobile) throw new Error("Invalid synthetic credential mapping.");
    expected.delete(row.id);
    if (account.status === "ACTIVE") eligible.push(row);
  }
  if (expected.size !== 0) throw new Error("Incomplete synthetic credential inventory.");
  return eligible;
}

/** Reads separate owner credentials with TLS validation and the isolated catalog pinned. */
function ownerConfig(env) {
  const url = new URL(env.PRODUCT_FLOW_DB_BOOTSTRAP_OWNER_URL ?? "");
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const port = Number(url.port);
  if (
    url.protocol !== "sqlserver:" ||
    !url.hostname ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !user ||
    !password ||
    ["productflow_app", "productflow_guardedwriter"].includes(user.toLowerCase()) ||
    url.pathname !== "/" + database ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid isolated owner configuration.");
  }
  const ca = env.PRODUCT_FLOW_DB_CA_FILE ? readFileSync(env.PRODUCT_FLOW_DB_CA_FILE) : undefined;
  return {
    server: url.hostname,
    port,
    user,
    password,
    database,
    options: {
      encrypt: true,
      trustServerCertificate: false,
      ...(ca ? { cryptoCredentialsDetails: { ca } } : {}),
    },
  };
}

/** Inserts missing credentials and redacted audit under the exclusive authorization lock. */
async function applyBootstrap(client, payload) {
  const initialHash = frozen.files.find(({ path }) => path.endsWith("/migration.sql")).sha256;
  const guardedHash = additive.files.find(({ path }) => path.endsWith("/migration.sql")).sha256;
  return client.$transaction(
    async (transaction) => {
      const [report] = await transaction.$queryRaw`
      SET NOCOUNT ON;
      SET XACT_ABORT ON;
      IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
         OR ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')), N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\\MYSQL'
         OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0) <> 1 OR SUSER_SNAME() <> ORIGINAL_LOGIN()
         OR ISNULL(CONVERT(nvarchar(40),CONNECTIONPROPERTY('net_transport')), N'') <> N'TCP'
        THROW 51410, 'Use the approved isolated owner TCP session.', 1;
      IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations) <> 2
         OR NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations
           WHERE migration_name COLLATE Latin1_General_100_BIN2 = N'20261201000100_db001_initial'
             AND checksum COLLATE Latin1_General_100_BIN2 = ${initialHash}
             AND finished_at IS NOT NULL AND rolled_back_at IS NULL)
         OR NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations
           WHERE migration_name COLLATE Latin1_General_100_BIN2 = N'20261202000100_adr26_guarded_writes'
             AND checksum COLLATE Latin1_General_100_BIN2 = ${guardedHash}
             AND finished_at IS NOT NULL AND rolled_back_at IS NULL)
        THROW 51411, 'Expected exactly two reconciled migrations before bootstrap.', 1;
      EXEC guarded.LockBoundary 1;
      DECLARE @now datetime2(7) = SYSUTCDATETIME();
      DECLARE @input table (id int PRIMARY KEY,mobile nvarchar(16),hash nvarchar(512));
      INSERT @input SELECT id,mobile,hash FROM OPENJSON(${payload})
        WITH (id int,mobile nvarchar(16),hash nvarchar(512));
      IF EXISTS (SELECT 1 FROM @input s LEFT JOIN dbo.users u ON u.id=s.id
        WHERE u.id IS NULL OR u.mobile COLLATE Latin1_General_100_BIN2 <> s.mobile COLLATE Latin1_General_100_BIN2)
        THROW 51412, 'Live account identity differs from the synthetic inventory.', 1;
      DECLARE @eligible table (id int PRIMARY KEY);
      INSERT @eligible SELECT e.id FROM @input s
        JOIN dbo.users u ON u.id=s.id AND u.verified_mobile_at IS NOT NULL
        CROSS APPLY guarded.EligibleAccount(s.id,@now) e;
      DECLARE @inserted table (id int PRIMARY KEY);
      INSERT dbo.account_credentials (user_id,hash,updated_at,version)
        OUTPUT inserted.user_id INTO @inserted
        SELECT e.id,s.hash,@now,0 FROM @input s JOIN @eligible e ON e.id=s.id
        WHERE NOT EXISTS (SELECT 1 FROM dbo.account_credentials c WITH (UPDLOCK,HOLDLOCK) WHERE c.user_id=s.id);
      INSERT dbo.authentication_audit (user_id,event,outcome,reason,occurred_at)
        SELECT id,N'credential.bootstrap',N'success',NULL,@now FROM @inserted;
      SELECT (SELECT COUNT(*) FROM @input) AS candidates,
             (SELECT COUNT(*) FROM @eligible) AS eligible,
             (SELECT COUNT(*) FROM @inserted) AS inserted;
    `;
      if (
        !report ||
        ![report.candidates, report.eligible, report.inserted].every(Number.isInteger) ||
        report.inserted < 0 ||
        report.inserted > report.eligible ||
        report.eligible > report.candidates
      ) {
        throw new Error("Missing redacted bootstrap result.");
      }
      return report;
    },
    { isolationLevel: "Serializable" },
  );
}

/** Runs only after the owner supplies the exact isolated execution switch. */
async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== "--apply-isolated") {
    throw new Error("Explicit isolated bootstrap approval is required.");
  }
  const file = join(root, "data", "local", "synthetic-password-hashes.json");
  const payload = JSON.stringify(selectBootstrapRows(JSON.parse(readFileSync(file, "utf8"))));
  const { PrismaMssql } = require("@prisma/adapter-mssql");
  const { PrismaClient } = require("@prisma/client");
  const client = new PrismaClient({ adapter: new PrismaMssql(ownerConfig(process.env)) });
  try {
    console.log("Bootstrap completed", await applyBootstrap(client, payload));
  } finally {
    await client.$disconnect();
  }
}

if (require.main === module) {
  main().catch(() => {
    console.error(
      "Isolated bootstrap did not report success. Check approved prerequisites without logging credentials or hashes.",
    );
    process.exitCode = 1;
  });
}

module.exports = { applyBootstrap, selectBootstrapRows };
