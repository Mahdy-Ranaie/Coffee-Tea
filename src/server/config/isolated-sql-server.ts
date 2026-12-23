import "server-only";

import { readFileSync } from "node:fs";

/** Approved application logins and their server-only connection settings. */
export const applicationSqlLogins = {
  runtime: { variable: "PRODUCT_FLOW_DB_RUNTIME_URL", login: "ProductFlow_App" },
  guardedWriter: {
    variable: "PRODUCT_FLOW_DB_GUARDED_WRITER_URL",
    login: "ProductFlow_GuardedWriter",
  },
} as const;

/** Name of a restricted application connection. */
export type ApplicationSqlIdentity = keyof typeof applicationSqlLogins;

const isolatedApplicationUrl = "PRODUCT_FLOW_DB_APP_URL";
const isolatedApplicationLogin = "ProductFlow_ML001_Runtime";

/** Identifies an explicitly selected primary development database. */
export function primaryDevelopmentSqlSelected() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.PRODUCT_FLOW_DB_TARGET === "ProductFlow_Dev"
  );
}

/** Selects the single application pool only for the explicitly enabled isolated rehearsal. */
export function singleIsolatedSqlSelected() {
  if (process.env.PRODUCT_FLOW_ML001_ISOLATED_ACCESS !== "1") return false;
  if (
    process.env.PRODUCT_FLOW_DB_TARGET !== isolatedSqlDatabase ||
    process.env.NODE_ENV !== "development"
  ) {
    throw new Error("ML-ACCESS-01 requires isolated SQL Server development mode.");
  }
  return true;
}

/** The database authorized for DB-R05 and DB-R06 application integration. */
export const isolatedSqlDatabase = "ProductFlow_Dev_ADR26_Isolated";

/** Resolves the exact approved development catalog independently of credentials. */
function configuredSqlDatabase() {
  const target = process.env.PRODUCT_FLOW_DB_TARGET || "ProductFlow_Dev";
  if (target !== isolatedSqlDatabase && target !== "ProductFlow_Dev") {
    throw new Error("Invalid PRODUCT_FLOW_DB_TARGET.");
  }
  if (target === "ProductFlow_Dev" && process.env.NODE_ENV !== "development") {
    throw new Error("The primary development catalog requires development mode.");
  }
  return target;
}

/**
 * Selects SQL Server for normal application execution. Only explicit test
 * harnesses without a SQL target or connection may use fixture composition.
 */
export function isolatedSqlSelected() {
  const explicitSql =
    Boolean(process.env.PRODUCT_FLOW_DB_TARGET) ||
    process.env.PRODUCT_FLOW_PERSISTENCE === "sqlserver" ||
    Boolean(process.env[isolatedApplicationUrl]) ||
    Object.values(applicationSqlLogins).some(({ variable }) => Boolean(process.env[variable]));
  const fixtureHarness =
    process.env.VITEST === "true" || process.env.PRODUCT_FLOW_FIXTURE_TESTS === "1";
  return explicitSql || !fixtureHarness;
}

/**
 * Reads the supported Prisma JDBC-style fields, including brace-escaped passwords.
 * The instance name is passed separately for SQL Server Browser resolution.
 */
function parsePrismaUrl(value: string) {
  const separator = value.indexOf(";");
  const authority = /^sqlserver:\/\/([\w.-]+)(?:\\(MYSQL))?(?::(\d{1,5}))?$/i.exec(
    value.slice(0, separator),
  );
  if (!authority || (authority[2] && authority[3])) return;

  const fields = new Map<string, string>();
  const property = /;([a-z]+)=(\{[^}]*\}|[^;{}]*)(?=;|$)/iy;
  for (let offset = separator; offset < value.length;) {
    property.lastIndex = offset;
    const match = property.exec(value);
    if (!match) return;
    const key = match[1].toLowerCase();
    if (
      !["database", "schema", "user", "password", "encrypt", "trustservercertificate"].includes(
        key,
      ) ||
      fields.has(key)
    )
      return;
    fields.set(key, match[2].startsWith("{") ? match[2].slice(1, -1) : match[2]);
    offset = property.lastIndex;
  }
  if (
    (fields.has("schema") && fields.get("schema") !== "dbo") ||
    (fields.has("encrypt") && fields.get("encrypt")?.toLowerCase() !== "true") ||
    (fields.has("trustservercertificate") &&
      fields.get("trustservercertificate")?.toLowerCase() !== "false")
  )
    return;
  return {
    host: authority[1],
    instanceName: authority[2],
    port: authority[3] ? Number(authority[3]) : undefined,
    database: fields.get("database"),
    user: fields.get("user"),
    password: fields.get("password"),
  };
}

/** Reads the application URI form with percent-encoded credentials. */
function parseApplicationUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "sqlserver:" || url.search || url.hash) return;
  return {
    host: url.hostname,
    instanceName: undefined,
    port: Number(url.port),
    database: url.pathname.slice(1),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
  };
}

/**
 * Parses a server-only Prisma SQL Server connection string or application URI.
 * The supplied TCP host must match the server certificate. The connection
 * factory verifies the authenticated instance and database independently.
 * Throws sanitized errors so invalid settings cannot disclose a connection string.
 */
export function readIsolatedSqlConfig(identity: ApplicationSqlIdentity) {
  const database = configuredSqlDatabase();
  const primaryDevelopment = primaryDevelopmentSqlSelected();
  const { variable, login } = singleIsolatedSqlSelected()
    ? { variable: isolatedApplicationUrl, login: isolatedApplicationLogin }
    : primaryDevelopment && identity === "runtime" && process.env[isolatedApplicationUrl]?.trim()
      ? { variable: isolatedApplicationUrl, login: applicationSqlLogins.runtime.login }
      : applicationSqlLogins[identity];
  const value = process.env[variable];
  if (!value) throw new Error(`Missing server setting ${variable}.`);

  let settings;
  try {
    settings = /^sqlserver:\/\/[^/]+;/i.test(value)
      ? parsePrismaUrl(value)
      : parseApplicationUrl(value);
  } catch {
    throw new Error(`Invalid server setting ${variable}.`);
  }
  if (
    !settings?.host ||
    (settings.port !== undefined && (settings.port < 1 || settings.port > 65535)) ||
    settings.user !== login ||
    !settings.password ||
    settings.database !== database
  ) {
    throw new Error(`Invalid isolated application target or identity in ${variable}.`);
  }

  const certificateFile = process.env.PRODUCT_FLOW_DB_CA_FILE;
  let ca: Buffer | undefined;
  if (certificateFile) {
    try {
      ca = readFileSync(certificateFile);
    } catch {
      throw new Error("Cannot read the configured SQL Server public CA file.");
    }
  }

  return {
    server: settings.host,
    port: settings.port,
    database,
    user: login,
    password: settings.password,
    connectionTimeout: 5000,
    requestTimeout: 10000,
    options: {
      encrypt: true,
      trustServerCertificate: false,
      ...(ca ? { cryptoCredentialsDetails: { ca } } : {}),
      ...(settings.instanceName ? { instanceName: settings.instanceName } : {}),
    },
  };
}
