import "server-only";

import { PrismaMssql } from "@prisma/adapter-mssql";
import { PrismaClient } from "@prisma/client";
import {
  readIsolatedSqlConfig,
  singleIsolatedSqlSelected,
  type ApplicationSqlIdentity,
} from "../config/isolated-sql-server";

let runtimeConnection: Promise<PrismaClient> | undefined;
let writerConnection: Promise<PrismaClient> | undefined;

/** Reuses the verified runtime pool. A failed initialization may be retried without fallback. */
export function getIsolatedRuntimeSql(): Promise<PrismaClient> {
  return (runtimeConnection ??= connectIsolatedSql("runtime").catch((error: unknown) => {
    runtimeConnection = undefined;
    throw error;
  }));
}

/** Reuses the restricted guarded executor pool on primary development; the historical explicit isolated mode shares its approved restricted login. */
export function getIsolatedGuardedSql(): Promise<PrismaClient> {
  if (singleIsolatedSqlSelected()) return getIsolatedRuntimeSql();
  return (writerConnection ??= connectIsolatedSql("guardedWriter").catch((error: unknown) => {
    writerConnection = undefined;
    throw error;
  }));
}

/** Retains only known diagnostic codes. Driver messages may contain connection details. */
function connectionFailureCode(error: unknown): string {
  if (!error || typeof error !== "object") return "UNKNOWN";
  for (const property of ["code", "errorCode"] as const) {
    const code = Reflect.get(error, property);
    if (
      typeof code === "string" &&
      /^(P\d{4}|EINSTLOOKUP|ESOCKET|ETIMEOUT|ELOGIN|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ERR_TLS_CERT_ALTNAME_INVALID|DEPTH_ZERO_SELF_SIGNED_CERT|UNABLE_TO_VERIFY_LEAF_SIGNATURE)$/.test(
        code,
      )
    ) {
      return code;
    }
  }
  const cause = Reflect.get(error, "cause") ?? Reflect.get(error, "originalError");
  return cause && cause !== error ? connectionFailureCode(cause) : "UNKNOWN";
}

/**
 * Opens a restricted Prisma SQL Server pool and verifies the live TCP identity,
 * database and instance before handing it to a repository. The caller owns
 * disconnection. Connection failures surface through a redacted error.
 */
export async function connectIsolatedSql(identity: ApplicationSqlIdentity): Promise<PrismaClient> {
  const config = readIsolatedSqlConfig(identity);
  const client = new PrismaClient({ adapter: new PrismaMssql(config) });
  let rows: {
    instance_ok: number;
    database_name: string;
    login_name: string;
    user_name: string;
    transport: string;
  }[];
  try {
    rows = await client.$queryRaw<typeof rows>`
      SELECT CASE WHEN CONVERT(nvarchar(128), SERVERPROPERTY('ServerName'))
        COLLATE Latin1_General_100_CI_AS_SC = N'c23018\\MYSQL' THEN 1 ELSE 0 END AS instance_ok,
        DB_NAME() AS database_name, ORIGINAL_LOGIN() AS login_name, USER_NAME() AS user_name,
        CONVERT(nvarchar(40), CONNECTIONPROPERTY('net_transport')) AS transport;
    `;
  } catch (error) {
    await client.$disconnect().catch(() => undefined);
    throw new Error(
      `Certificate-validated SQL Server connection failed for ${identity} (${connectionFailureCode(error)}).`,
    );
  }

  const [session] = rows;
  if (
    rows.length !== 1 ||
    session?.instance_ok !== 1 ||
    session.database_name !== config.database ||
    session.login_name !== config.user ||
    session.user_name !== config.user ||
    session.transport !== "TCP"
  ) {
    await client.$disconnect();
    throw new Error(`Unexpected SQL Server session identity or target for ${identity}.`);
  }
  return client;
}
