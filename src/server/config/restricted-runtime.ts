import "server-only";
import {
  applicationSqlLogins,
  primaryDevelopmentSqlSelected,
  readIsolatedSqlConfig,
} from "./isolated-sql-server";

/** Checks configuration without connecting, requiring both distinct restricted primary application identities. */
export function restrictedPrimaryRuntimeConfigured(): boolean {
  if (!primaryDevelopmentSqlSelected()) return false;
  try {
    return (
      readIsolatedSqlConfig("runtime").user === applicationSqlLogins.runtime.login &&
      readIsolatedSqlConfig("guardedWriter").user === applicationSqlLogins.guardedWriter.login
    );
  } catch {
    return false;
  }
}
