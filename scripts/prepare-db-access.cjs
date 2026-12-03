const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { developmentTargetGuard } = require("./db001-development-target.cjs");
const policy = require("../docs/database/DB-ACCESS-001-PERMISSIONS.json");
const manifest = require("../docs/database/ssms/DB-EXEC-001-CHECKSUMS.json");

const root = join(__dirname, "..");
const folder = "docs/database/ssms/access/";
const isolated = "ProductFlow_Dev_ADR26_Isolated";
const additiveManifest = require("../docs/database/ssms/guarded/ADR26-CHECKSUMS.json");
const additiveName = "20261202000100_adr26_guarded_writes";
const additiveSha = additiveManifest.files.find(({ path }) =>
  path.endsWith(additiveName + "/migration.sql"),
).sha256;
const migrationName = "20261201000100_db001_initial";
const { sha256 } = manifest.files.find(({ path }) =>
  path.endsWith(migrationName + "/migration.sql"),
);
const role = "[ProductFlow_Runtime]";
const exactCollation = " COLLATE Latin1_General_100_BIN2";
const connectSql = "ISNULL(HAS_PERMS_BY_NAME(NULL, N'SERVER', N'CONNECT SQL'), 0) <> 1";
const msdbProbe = `IF NOT EXISTS (
  SELECT 1 FROM sys.databases WHERE database_id = 4 AND name = N'msdb'
    AND state = 0 AND user_access = 0
)
  THROW 51217, 'msdb is unavailable or restricted. Isolation remains unverified.', 4;
DECLARE @msdbProbe nvarchar(max) = N'
IF USER_NAME() <> N''guest'' OR EXISTS (
  SELECT 1 FROM sys.user_token WHERE type IN (N''DATABASE ROLE'', N''SQL USER'')
    AND name NOT IN (N''public'', N''guest'')
) OR EXISTS (
  SELECT 1 FROM sys.fn_my_permissions(NULL, N''DATABASE'')
  WHERE permission_name NOT IN (N''CONNECT'', N''VIEW ANY COLUMN ENCRYPTION KEY DEFINITION'',
                                N''VIEW ANY COLUMN MASTER KEY DEFINITION'')
 ) OR EXISTS (
  SELECT 1 FROM sys.schemas s
  CROSS APPLY sys.fn_my_permissions(QUOTENAME(s.name), N''SCHEMA'') p
  WHERE s.name NOT IN (N''sys'', N''INFORMATION_SCHEMA'')
)
  THROW 51215, ''Unexpected msdb identity or database or schema permissions.'', 2;
IF EXISTS (
  SELECT 1 FROM sys.objects o
  CROSS APPLY sys.fn_my_permissions(QUOTENAME(SCHEMA_NAME(o.schema_id)) + N''.'' + QUOTENAME(o.name), N''OBJECT'') p
  WHERE o.is_ms_shipped = 0
     OR (SCHEMA_NAME(o.schema_id) = N''dbo'' AND o.name IN (
       N''sysjobs'', N''sysjobsteps'', N''sysjobhistory'', N''sysproxies'',
       N''backupset'', N''backupmediafamily'', N''restorehistory'',
       N''sysmail_allitems'', N''sysssispackages''
     ))
)
  THROW 51215, ''Unexpected access to custom objects or sensitive msdb data.'', 3;
IF EXISTS (
  SELECT 1 FROM (VALUES (N''dbo.sp_add_job''), (N''dbo.sp_update_job''), (N''dbo.sp_delete_job''),
    (N''dbo.sp_add_jobstep''), (N''dbo.sp_update_jobstep''), (N''dbo.sp_start_job''),
    (N''dbo.sp_stop_job''), (N''dbo.sp_add_proxy''), (N''dbo.sp_send_dbmail''),
    (N''dbo.sp_delete_backuphistory''), (N''dbo.sp_ssis_addpackage''),
    (N''dbo.sp_ssis_deletepackage'')) AS sensitive(name)
  WHERE HAS_PERMS_BY_NAME(sensitive.name, N''OBJECT'', N''EXECUTE'') = 1
)
  THROW 51215, ''Unexpected execution permission on a sensitive msdb operation.'', 4;';`;
const checkMsdb = `IF HAS_DBACCESS(N'msdb') IS NULL
  THROW 51217, 'msdb access could not be verified.', 5;
IF HAS_DBACCESS(N'msdb') = 1
  EXEC msdb.sys.sp_executesql @msdbProbe;`;

/**
 * Renders the shared owner-session checks before access configuration or verification.
 * The batch throws unless the instance, database context and owner session match the
 * approved setup. Local Shared Memory is permitted. On TCP, the owner validates the certificate in the client.
 * @param {string} database - The context required for this batch.
 * @returns {string} Target and session guard SQL.
 */
function ownerGuard(database) {
  return `USE [${database}];
SET NOCOUNT ON;
${developmentTargetGuard(51200)}
IF DB_NAME() <> N'${database}' OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'), 0) <> 1
   OR SUSER_SNAME() <> ORIGINAL_LOGIN() OR @@TRANCOUNT <> 0
  THROW 51201, 'Use a fresh owner administration session in the required database.', 1;
IF NOT EXISTS (
  SELECT 1 FROM sys.dm_exec_connections
  WHERE session_id = @@SPID
    AND (
      net_transport = N'Shared memory'
      OR (
        net_transport = N'TCP'
        AND encrypt_option = N'TRUE'
      )
    )
)
  THROW 51202, 'Use local Shared Memory or encrypted TCP with certificate validation enabled in the client.', 1;`;
}

/**
 * Expands the explicit policy into catalog rows used by both SQL assignment and verification.
 * All updates use individual physical columns, and migration history is denied explicitly.
 * @returns {{table: string, permission: string, state: string, column?: string}[]} Permission rows.
 */
function objectPermissions() {
  const permissions = [];
  for (const [table, operations] of [
    ...policy.readOnly.map((table) => [table, ["SELECT"]]),
    ...policy.readAndAppend.map((table) => [table, ["SELECT", "INSERT"]]),
    ...policy.appendOnly.map((table) => [table, ["INSERT"]]),
    ...Object.keys(policy.readInsertAndUpdate).map((table) => [table, ["SELECT", "INSERT"]]),
    ...Object.keys(policy.readAndUpdate).map((table) => [table, ["SELECT"]]),
  ]) {
    for (const permission of operations) permissions.push({ table, permission, state: "G" });
  }
  for (const [table, columns] of Object.entries({
    ...policy.readInsertAndUpdate,
    ...policy.readAndUpdate,
  })) {
    for (const column of columns)
      permissions.push({ table, column, permission: "UPDATE", state: "G" });
  }
  for (const permission of [
    "SELECT",
    "INSERT",
    "UPDATE",
    "DELETE",
    "ALTER",
    "CONTROL",
    "REFERENCES",
    "VIEW DEFINITION",
  ])
    permissions.push({ table: "_prisma_migrations", permission, state: "D" });
  return permissions;
}

const permissions = objectPermissions();
const loginLookup = `DECLARE @login_id int = SUSER_ID(N'ProductFlow_App');
IF NOT EXISTS (
  SELECT 1 FROM sys.sql_logins
    WHERE principal_id = @login_id AND name = N'ProductFlow_App'
)
  THROW 51203, 'Expected the SQL login created by the owner through the secure client.', 1;
IF EXISTS (SELECT 1 FROM sys.server_role_members WHERE member_principal_id = @login_id)
   OR EXISTS (SELECT 1 FROM sys.server_principals WHERE owning_principal_id = @login_id)
   OR EXISTS (SELECT 1 FROM sys.databases WHERE owner_sid = SUSER_SID(N'ProductFlow_App'))
   OR EXISTS (
     SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id = @login_id
     AND NOT (class = 100 AND ((permission_name = N'CONNECT SQL' AND state = 'G')
       OR (permission_name = N'VIEW ANY DATABASE' AND state = 'D')))
   )
  THROW 51204, 'The login has pre-existing server privileges or ownership.', 1;`;
const disabledLogin = `IF NOT EXISTS (SELECT 1 FROM sys.sql_logins WHERE principal_id = @login_id AND is_disabled = 1)
   OR EXISTS (SELECT 1 FROM sys.dm_exec_sessions WHERE original_login_name = N'ProductFlow_App')
  THROW 51205, 'Keep the runtime login disabled and close its sessions during provisioning.', 1;`;
const reconciliation = `IF OBJECT_ID(N'dbo._prisma_migrations', N'U') IS NULL
  THROW 51206, 'Approved migration history is missing.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations) <> 1
   OR NOT EXISTS (
     SELECT 1 FROM dbo._prisma_migrations
     WHERE migration_name = N'${migrationName}'
       AND checksum COLLATE Latin1_General_100_BIN2 = N'${sha256}'
       AND finished_at IS NOT NULL AND rolled_back_at IS NULL
   )
  THROW 51206, 'Expected the single reconciled migration with the frozen SQL checksum.', 2;`;
const isolatedHistory = `IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'${isolated}'
  THROW 51208, 'Connect to the isolated database only.', 1;
IF OBJECT_ID(N'dbo._prisma_migrations', N'U') IS NULL
  THROW 51206, 'Approved migration history is missing.', 1;
IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations) <> 2
   OR NOT EXISTS (
     SELECT 1 FROM dbo._prisma_migrations WHERE migration_name COLLATE Latin1_General_100_BIN2 = N'${migrationName}'
       AND checksum COLLATE Latin1_General_100_BIN2 = N'${sha256}'
       AND finished_at IS NOT NULL AND rolled_back_at IS NULL
   )
   OR NOT EXISTS (
     SELECT 1 FROM dbo._prisma_migrations WHERE migration_name COLLATE Latin1_General_100_BIN2 = N'${additiveName}'
       AND checksum COLLATE Latin1_General_100_BIN2 = N'${additiveSha}'
       AND finished_at IS NOT NULL AND rolled_back_at IS NULL
   )
  THROW 51206, 'Expected exactly two completed isolated migrations with approved checksums.', 2;`;

const isolatedWriterBoundary = `DECLARE @writer_login_id int = SUSER_ID(N'ProductFlow_GuardedWriter');
IF EXISTS (SELECT 1 FROM sys.server_principals WHERE owning_principal_id = @writer_login_id)
   OR EXISTS (SELECT 1 FROM sys.databases WHERE owner_sid = SUSER_SID(N'ProductFlow_GuardedWriter'))
   OR EXISTS (SELECT 1 FROM sys.linked_logins
     WHERE server_id <> 0 AND local_principal_id IN (0, @writer_login_id))
  THROW 51204, 'The guarded writer has ownership or linked access.', 1;`;

/** Renders a nonfatal discovery warning for one of the isolated application logins. */
function discoveryWarning(login) {
  return `IF NOT EXISTS (
  SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id = SUSER_ID(N'${login}')
    AND class = 100 AND permission_name = N'VIEW ANY DATABASE' AND state = 'D'
)
  PRINT N'WARNING (isolated development only): ${login} lacks an explicit DENY VIEW ANY DATABASE.';`;
}

const runtimeDiscoveryWarning = discoveryWarning("ProductFlow_App");
const writerDiscoveryWarning = discoveryWarning("ProductFlow_GuardedWriter");

const isolatedLoginPreflight = `USE [${isolated}];
${isolatedHistory}
USE [master];
${isolatedWriterBoundary}
IF NOT EXISTS (
  SELECT 1 FROM sys.sql_logins WHERE principal_id = @writer_login_id
    AND name = N'ProductFlow_GuardedWriter' AND is_disabled = 1
) OR EXISTS (
  SELECT 1 FROM sys.dm_exec_sessions WHERE original_login_name = N'ProductFlow_GuardedWriter'
) OR EXISTS (
  SELECT 1 FROM sys.server_role_members WHERE member_principal_id = @writer_login_id
) OR EXISTS (
  SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id = @writer_login_id
    AND NOT (class = 100 AND ((permission_name = N'CONNECT SQL' AND state = 'G')
      OR (permission_name = N'VIEW ANY DATABASE' AND state = 'D')))
)
  THROW 51204, 'Expected a disabled guarded writer without active sessions, ownership or elevated permissions.', 1;
ALTER LOGIN [ProductFlow_GuardedWriter] WITH DEFAULT_DATABASE = [${isolated}],
  CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;`;
/** Renders the access boundary, excluding the local server mapping for the isolated package. */
function securityBoundary(database) {
  return `IF EXISTS (
  SELECT 1 FROM sys.databases WHERE database_id = DB_ID()
    AND (is_trustworthy_on = 1 OR is_db_chaining_on = 1)
) OR EXISTS (
  SELECT 1 FROM sys.configurations
  WHERE name IN (N'cross db ownership chaining', N'Ad Hoc Distributed Queries')
    AND value_in_use <> 0
) OR EXISTS (
  SELECT 1 FROM sys.linked_logins AS l
  WHERE ${database === isolated ? "l.server_id <> 0 AND " : ""}l.local_principal_id IN (0, @login_id)
)
  THROW 51207, 'Review cross-database trust or remote access before enabling this login.', 1;`;
}
/** Requires reviewed login settings. Only the isolated variant may warn on missing discovery denial. */
function configuredLogin(database) {
  return `IF NOT EXISTS (
  SELECT 1 FROM sys.sql_logins
  WHERE principal_id = @login_id AND default_database_name = DB_NAME()
    AND is_policy_checked = 1 AND is_expiration_checked = 0
)${
    database === isolated
      ? ""
      : ` OR NOT EXISTS (
  SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id = @login_id
    AND class = 100 AND permission_name = N'VIEW ANY DATABASE' AND state = 'D'
)`
  }
  THROW 51209, 'Complete the runtime login configuration first.', 1;${database === isolated ? "\n" + runtimeDiscoveryWarning : ""}`;
}
const catalogRows = permissions.map(({ table, column, permission, state }) => {
  const object = "OBJECT_ID(N'dbo." + table + "', N'U')";
  const minorId = column ? "COLUMNPROPERTY(" + object + ", N'" + column + "', 'ColumnId')" : "0";
  return "  (1, " + object + ", " + minorId + ", N'" + permission + "', '" + state + "')";
});

/** Builds the original runtime sequence or its isolated counterpart with the same grant policy. */
function runtimeScripts(database, history) {
  return {
    "01-configure-runtime-login.sql": [
      ownerGuard("master"),
      loginLookup,
      disabledLogin,
      `IF DB_ID(N'${database}') IS NULL
  THROW 51208, 'The approved target database must already exist.', 1;
${database === isolated ? isolatedLoginPreflight + "\n" : ""}ALTER LOGIN [ProductFlow_App] WITH DEFAULT_DATABASE = [${database}],
  CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;
${database === isolated ? runtimeDiscoveryWarning + "\n" + writerDiscoveryWarning : "DENY VIEW ANY DATABASE TO [ProductFlow_App];"}`,
    ],
    "02-assign-runtime-role.sql": [
      ownerGuard(database),
      loginLookup,
      disabledLogin,
      history,
      securityBoundary(database),
      configuredLogin(database),
      `IF DATABASE_PRINCIPAL_ID(N'ProductFlow_App') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID(N'ProductFlow_PermissionMaintenance') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID(N'ProductFlow_RetentionMaintenance') IS NOT NULL
   OR EXISTS (SELECT 1 FROM sys.database_principals WHERE sid = SUSER_SID(N'ProductFlow_App'))
  THROW 51210, 'An existing role or user requires owner review.', 1;
SET XACT_ABORT ON;
BEGIN TRY
  BEGIN TRANSACTION;
  CREATE ROLE [ProductFlow_Runtime] AUTHORIZATION [dbo];
  CREATE USER [ProductFlow_App] FOR LOGIN [ProductFlow_App] WITH DEFAULT_SCHEMA = [dbo];
  CREATE USER [ProductFlow_PermissionMaintenance] WITHOUT LOGIN;
  CREATE USER [ProductFlow_RetentionMaintenance] WITHOUT LOGIN;
  REVOKE CONNECT FROM [ProductFlow_App];
  REVOKE CONNECT FROM [ProductFlow_PermissionMaintenance];
  REVOKE CONNECT FROM [ProductFlow_RetentionMaintenance];
  GRANT CONNECT TO [ProductFlow_Runtime];`,
      ...permissions.map(({ table, permission, state, column }) => {
        const verb = state === "G" ? "GRANT" : "DENY";
        const target = `[dbo].[${table}]${column ? " ([" + column + "])" : ""}`;
        return `  ${verb} ${permission} ON OBJECT::${target} TO ${role};`;
      }),
      `  ALTER ROLE [ProductFlow_Runtime] ADD MEMBER [ProductFlow_App];
  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;`,
    ],
    "03-verify-runtime-access.sql": [
      ownerGuard(database),
      loginLookup,
      history,
      securityBoundary(database),
      configuredLogin(database),
      `DECLARE @user_id int = DATABASE_PRINCIPAL_ID(N'ProductFlow_App');
DECLARE @role_id int = DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime');
IF NOT EXISTS (
  SELECT 1 FROM sys.database_principals
  WHERE principal_id = @user_id AND type = 'S' AND authentication_type = 1
    AND sid = SUSER_SID(N'ProductFlow_App') AND default_schema_name = N'dbo'
) OR NOT EXISTS (
  SELECT 1 FROM sys.database_principals
  WHERE principal_id = @role_id AND type = 'R' AND owning_principal_id = DATABASE_PRINCIPAL_ID(N'dbo')
) OR NOT EXISTS (
  SELECT 1 FROM sys.database_role_members
  WHERE role_principal_id = @role_id AND member_principal_id = @user_id
) OR EXISTS (
  SELECT 1 FROM sys.database_role_members
  WHERE (member_principal_id = @user_id AND role_principal_id <> @role_id)
     OR (role_principal_id = @role_id AND member_principal_id <> @user_id)
     OR member_principal_id = @role_id
) OR EXISTS (
  SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id = @user_id
) OR EXISTS (
  SELECT 1 FROM sys.schemas WHERE principal_id IN (@user_id, @role_id)
) OR EXISTS (
  SELECT 1 FROM sys.objects WHERE principal_id IN (@user_id, @role_id)
) OR EXISTS (
  SELECT 1 FROM sys.database_principals WHERE owning_principal_id IN (@user_id, @role_id)
) OR EXISTS (
  SELECT 1 FROM sys.database_permissions
  WHERE grantee_principal_id = DATABASE_PRINCIPAL_ID(N'public')
    AND state IN ('G', 'W')
    AND NOT (state = 'G' AND (
      (class = 0 AND permission_name IN (N'CONNECT', N'VIEW ANY COLUMN ENCRYPTION KEY DEFINITION',
                                         N'VIEW ANY COLUMN MASTER KEY DEFINITION'))
      OR (class = 1 AND (
        ISNULL(OBJECTPROPERTYEX(major_id, 'IsMSShipped'), 0) = 1
        OR EXISTS (SELECT 1 FROM sys.system_objects s WHERE s.object_id = major_id)
      ))
    ))
) OR EXISTS (
  SELECT 1 FROM sys.server_permissions
  WHERE grantee_principal_id = (SELECT principal_id FROM sys.server_principals WHERE name = N'public')
    AND state IN ('G', 'W')
    AND NOT (state = 'G' AND (
      (class = 100 AND permission_name IN (N'CONNECT SQL', N'VIEW ANY DATABASE'))
      OR (class_desc = N'ENDPOINT' AND permission_name = N'CONNECT')
    ))
)
  THROW 51211, 'Runtime user mapping, role membership, direct grants or ownership differ.', 1;

DECLARE @maintenance TABLE (principal_id int PRIMARY KEY);
INSERT INTO @maintenance
SELECT p.principal_id FROM sys.database_principals p
WHERE p.name IN (N'ProductFlow_PermissionMaintenance', N'ProductFlow_RetentionMaintenance')
  AND p.type = 'S' AND p.authentication_type = 0
  AND NOT EXISTS (SELECT 1 FROM sys.server_principals s WHERE s.sid = p.sid);
IF (SELECT COUNT(*) FROM @maintenance) <> 2
   OR EXISTS (SELECT 1 FROM sys.database_permissions WHERE grantee_principal_id IN (SELECT principal_id FROM @maintenance))
   OR EXISTS (SELECT 1 FROM sys.database_role_members WHERE member_principal_id IN (SELECT principal_id FROM @maintenance))
   OR EXISTS (SELECT 1 FROM sys.schemas WHERE principal_id IN (SELECT principal_id FROM @maintenance))
   OR EXISTS (SELECT 1 FROM sys.objects WHERE principal_id IN (SELECT principal_id FROM @maintenance))
   OR EXISTS (SELECT 1 FROM sys.database_principals WHERE owning_principal_id IN (SELECT principal_id FROM @maintenance))
   OR EXISTS (SELECT 1 FROM sys.sql_modules WHERE execute_as_principal_id IN (SELECT principal_id FROM @maintenance))
  THROW 51216, 'Expected two isolated maintenance users with no direct permissions, roles, ownership or bound modules.', 1;

DECLARE @expected TABLE (class int, major_id int NOT NULL, minor_id int NOT NULL, permission_name sysname, state char(1));
INSERT INTO @expected VALUES
  (0, 0, 0, N'CONNECT', 'G'),
${catalogRows.join(",\n")};
DECLARE @actual TABLE (class int, major_id int, minor_id int, permission_name sysname, state char(1));
INSERT INTO @actual
SELECT class, major_id, minor_id, permission_name, state
FROM sys.database_permissions WHERE grantee_principal_id = @role_id;
IF EXISTS (SELECT * FROM @expected EXCEPT SELECT * FROM @actual)
   OR EXISTS (SELECT * FROM @actual EXCEPT SELECT * FROM @expected)
  THROW 51212, 'Runtime role grants and denials differ from the allowlist.', 1;

-- Capture securables under the owner before runtime metadata filtering applies.
DECLARE @databases TABLE (database_id int PRIMARY KEY, name sysname, state tinyint, user_access tinyint);
INSERT INTO @databases SELECT database_id, name, state, user_access FROM sys.databases;
IF EXISTS (SELECT 1 FROM @databases WHERE state <> 0 OR user_access <> 0)
  THROW 51217, 'Database isolation is unverified while a database is offline or restricted.', 1;
DECLARE @objects TABLE (object_id int, name nvarchar(517), is_table bit);
INSERT INTO @objects
SELECT object_id, QUOTENAME(SCHEMA_NAME(schema_id)) + N'.' + QUOTENAME(name),
       IIF(type = 'U', 1, 0)
FROM sys.objects WHERE is_ms_shipped = 0;
DECLARE @columns TABLE (object_id int, column_id int, name sysname);
INSERT INTO @columns
SELECT c.object_id, c.column_id, c.name FROM sys.columns c
JOIN @objects o ON o.object_id = c.object_id
JOIN sys.objects catalog ON catalog.object_id = c.object_id
WHERE catalog.type IN ('U', 'V', 'IF', 'TF', 'FT');
DECLARE @schemas TABLE (name sysname);
INSERT INTO @schemas SELECT name FROM sys.schemas WHERE name NOT IN (N'sys', N'INFORMATION_SCHEMA');
-- SQL Server uses master and tempdb for system access. Check their custom objects separately.
DECLARE @systemDatabaseProbe nvarchar(max) = N'
IF EXISTS (
  SELECT 1 FROM sys.objects o
  CROSS APPLY sys.fn_my_permissions(QUOTENAME(SCHEMA_NAME(o.schema_id)) + N''.'' + QUOTENAME(o.name), N''OBJECT'') p
  WHERE o.is_ms_shipped = 0
)
  THROW 51215, ''Unexpected access to custom objects in a system database.'', 1;';
${database === isolated ? msdbProbe + "\nDECLARE @runtimeDisabled bit = (SELECT is_disabled FROM sys.sql_logins WHERE principal_id = @login_id);\n" : ""}DECLARE @cookie varbinary(8000);
BEGIN TRY
  EXECUTE AS LOGIN = 'ProductFlow_App' WITH COOKIE INTO @cookie;
  IF EXISTS (
    SELECT 1 FROM @databases WHERE name NOT IN (N'${database}', N'master', N'tempdb'${database === isolated ? ", N'msdb'" : ""})
      AND HAS_DBACCESS(name) IS NULL
  )
    THROW 51217, 'A database access result is unavailable. Isolation remains unverified.', 2;
  IF USER_NAME() <> N'ProductFlow_App' OR ISNULL(HAS_DBACCESS(N'${database}'), 0) <> 1
     OR ${database === isolated ? `(ISNULL(@runtimeDisabled, 0) = 0 AND ${connectSql})` : connectSql}
     OR EXISTS (
       SELECT 1 FROM @databases WHERE name NOT IN (N'${database}', N'master', N'tempdb'${database === isolated ? ", N'msdb'" : ""})
         AND HAS_DBACCESS(name) = 1
     )
     OR EXISTS (SELECT 1 FROM sys.fn_my_permissions(NULL, N'SERVER') WHERE permission_name${database === isolated ? " NOT IN (N'CONNECT SQL', N'VIEW ANY DATABASE')" : " <> N'CONNECT SQL'"})
     OR EXISTS (
       SELECT 1 FROM sys.fn_my_permissions(NULL, N'DATABASE')
       WHERE permission_name NOT IN (N'CONNECT', N'VIEW ANY COLUMN ENCRYPTION KEY DEFINITION',
                                    N'VIEW ANY COLUMN MASTER KEY DEFINITION')
     )
     OR EXISTS (
       SELECT 1 FROM @schemas s CROSS APPLY sys.fn_my_permissions(QUOTENAME(s.name), N'SCHEMA')
     )
    THROW 51213, 'Unexpected effective server, schema or cross-database privileges.', 1;

  IF EXISTS (
    SELECT 1 FROM @objects o
    CROSS JOIN (VALUES (N'INSERT'), (N'DELETE'), (N'ALTER'), (N'CONTROL'),
                       (N'EXECUTE'), (N'TAKE OWNERSHIP'), (N'VIEW DEFINITION')) p(name)
    WHERE ISNULL(HAS_PERMS_BY_NAME(o.name, N'OBJECT', p.name), 0) <>
      IIF(EXISTS (SELECT 1 FROM @expected e WHERE e.major_id = o.object_id
                  AND e.minor_id = 0 AND e.permission_name = p.name AND e.state = 'G'), 1, 0)
  ) OR EXISTS (
    SELECT 1 FROM @objects o WHERE o.is_table = 0
      AND (HAS_PERMS_BY_NAME(o.name, N'OBJECT', N'SELECT') = 1
           OR HAS_PERMS_BY_NAME(o.name, N'OBJECT', N'UPDATE') = 1
           OR HAS_PERMS_BY_NAME(o.name, N'OBJECT', N'REFERENCES') = 1)
  ) OR EXISTS (
    SELECT 1 FROM @columns c JOIN @objects o ON o.object_id = c.object_id
    CROSS JOIN (VALUES (N'SELECT'), (N'UPDATE'), (N'REFERENCES')) p(name)
    WHERE ISNULL(HAS_PERMS_BY_NAME(o.name, N'OBJECT', p.name, c.name, N'COLUMN'), 0) <>
      IIF(EXISTS (SELECT 1 FROM @expected e WHERE e.major_id = c.object_id
                  AND e.minor_id IN (0, c.column_id) AND e.permission_name = p.name AND e.state = 'G'), 1, 0)
  ) OR EXISTS (
    SELECT 1 FROM sys.user_token WHERE type IN (N'DATABASE ROLE', N'SQL USER')
      AND name NOT IN (N'public', N'ProductFlow_Runtime', N'ProductFlow_App')
  )
    THROW 51214, 'Effective runtime object or column permissions differ from the allowlist.', 1;
  EXEC master.sys.sp_executesql @systemDatabaseProbe;
  EXEC tempdb.sys.sp_executesql @systemDatabaseProbe;
${database === isolated ? "  " + checkMsdb.replaceAll("\n", "\n  ") + "\n" : ""}  REVERT WITH COOKIE = @cookie;
END TRY
BEGIN CATCH
  IF @cookie IS NOT NULL AND SUSER_SNAME() = N'ProductFlow_App' REVERT WITH COOKIE = @cookie;
  THROW;
END CATCH;
IF EXISTS (
  SELECT database_id, name${database === isolated ? exactCollation : ""}, state, user_access FROM @databases
  EXCEPT SELECT database_id, name${database === isolated ? exactCollation : ""}, state, user_access FROM sys.databases
) OR EXISTS (
  SELECT database_id, name${database === isolated ? exactCollation : ""}, state, user_access FROM sys.databases
  EXCEPT SELECT database_id, name${database === isolated ? exactCollation : ""}, state, user_access FROM @databases
)
  THROW 51217, 'The database inventory changed during verification. Isolation remains unverified.', 3;
SELECT N'ProductFlow_Runtime' AS verified_role, N'ProductFlow_App' AS verified_user,
       (SELECT COUNT(*) FROM @expected WHERE state = 'G') AS grant_count;`,
    ],
  };
}

/**
 * Renders an isolated guarded batch from the delivered SQL. Requires the reviewed preflight anchors.
 * @param {string} name - Delivered guarded script name.
 * @returns {string} Isolated batch with two-row history and matching login policy.
 */
function isolatedGuarded(name) {
  const source = readFileSync(join(root, "docs/database/ssms/guarded", name), "utf8");
  const targetGuard =
    "DB_NAME() COLLATE Latin1_General_100_BIN2 NOT IN (N'ProductFlow_Dev_ADR26_Isolated',N'ProductFlow_Dev')";
  const principalAnchor = "DECLARE @guarded int=";
  const loginCondition = "AND NOT (permission_name=N'CONNECT SQL' AND state=N'G'))";
  const effectiveServerCheck = "WHERE permission_name<>N'CONNECT SQL';";
  const permissionProjection = ",permission_name,state FROM ";
  const effectivePermission = "a.permission_name=p.permission_name";
  const literalPermission = "a.permission_name=p.permission AND";
  if (
    name === "06-verify-cutover-permissions.sql" &&
    [permissionProjection, effectivePermission, literalPermission].some(
      (anchor, index) => source.split(anchor).length !== (index === 0 ? 5 : 2),
    )
  )
    throw Error("Guarded permission comparison drift: " + name);
  if (
    [targetGuard, principalAnchor, loginCondition].some(
      (anchor) => source.split(anchor).length !== 2,
    )
  )
    throw Error("Guarded cutover preflight drift: " + name);
  const loginChecks = `IF (SELECT COUNT(*) FROM sys.sql_logins
    WHERE name IN (N'ProductFlow_App', N'ProductFlow_GuardedWriter')
      AND default_database_name COLLATE Latin1_General_100_BIN2 = N'${isolated}'
      AND is_policy_checked = 1 AND is_expiration_checked = 0) <> 2
    THROW 51209, 'Both logins require the isolated default database and reviewed password policy.', 1;
${runtimeDiscoveryWarning}
${writerDiscoveryWarning}
`;
  return source
    .replace(targetGuard, `DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'${isolated}'`)
    .replace(
      principalAnchor,
      isolatedHistory + "\n" + loginChecks + isolatedWriterBoundary + "\n" + principalAnchor,
    )
    .replace(
      loginCondition,
      "AND NOT (class=100 AND ((permission_name=N'CONNECT SQL' AND state=N'G')\n" +
        "        OR (permission_name=N'VIEW ANY DATABASE' AND state=N'D'))))",
    )
    .replace(
      effectiveServerCheck,
      "WHERE permission_name NOT IN (N'CONNECT SQL', N'VIEW ANY DATABASE');",
    )
    .replaceAll(
      permissionProjection,
      `,permission_name${exactCollation},state${exactCollation} FROM `,
    )
    .replace(
      effectivePermission,
      `a.permission_name${exactCollation}=p.permission_name${exactCollation}`,
    )
    .replace(
      literalPermission,
      `a.permission_name${exactCollation}=p.permission${exactCollation} AND`,
    )
    .replace(
      "WHERE database_id<>DB_ID() AND name NOT IN (N'master',N'tempdb');",
      `WHERE database_id<>DB_ID() AND name NOT IN (N'master',N'tempdb',N'msdb');
${msdbProbe}`,
    )
    .replace(
      "    IF @login=N'ProductFlow_App' EXECUTE AS LOGIN",
      `    DECLARE @loginDisabled bit = (SELECT is_disabled FROM sys.sql_logins WHERE principal_id = SUSER_ID(@login));
    IF @login=N'ProductFlow_App' EXECUTE AS LOGIN`,
    )
    .replace(
      "        REVERT;\n    END TRY",
      `        IF ISNULL(@loginDisabled, 0) = 0 AND ${connectSql}
            INSERT @issues VALUES (@login,N'SERVER',N'',N'MISSING CONNECT SQL');
        ${checkMsdb.replaceAll("\n", "\n        ")}
        REVERT;
    END TRY`,
    );
}

const isolatedScripts = {
  ...runtimeScripts(isolated, isolatedHistory),
  "05-assign-cutover-permissions.sql": [isolatedGuarded("05-assign-cutover-permissions.sql")],
  "06-verify-cutover-permissions.sql": [isolatedGuarded("06-verify-cutover-permissions.sql")],
  "07-verify-application-connection.sql": [
    `SET NOCOUNT ON;
${developmentTargetGuard(51200)}
IF DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'${isolated}'
   OR ORIGINAL_LOGIN() NOT IN (N'ProductFlow_App', N'ProductFlow_GuardedWriter')
   OR SUSER_SNAME() <> ORIGINAL_LOGIN() OR USER_NAME() <> ORIGINAL_LOGIN() OR @@TRANCOUNT <> 0
   OR ${connectSql}
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID
       AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
  THROW 51218, 'Connect directly with an approved application login over certificate-validated TCP.', 1;
IF ISNULL(HAS_DBACCESS(N'ProductFlow_Dev'), 1) <> 0
  THROW 51213, 'Access to ProductFlow_Dev was granted or could not be verified.', 1;
SELECT ORIGINAL_LOGIN() AS application_login, DB_NAME() AS target_database,
       net_transport, encrypt_option
FROM sys.dm_exec_connections WHERE session_id=@@SPID;`,
  ],
};
const check = process.argv.includes("--check");
const isolatedOnly = process.argv.includes("--isolated");
const variants = [
  ...(!isolatedOnly ? [[folder, runtimeScripts("ProductFlow_Dev", reconciliation)]] : []),
  [folder + "isolated/", isolatedScripts],
];
for (const [destination, scripts] of variants) {
  if (!check) mkdirSync(join(root, destination), { recursive: true });
  for (const [name, batches] of Object.entries(scripts)) {
    const path = join(root, destination, name);
    const contents =
      "-- Generated by scripts/prepare-db-access.cjs. Run only after separate execution approval.\n" +
      batches.map((batch) => batch.trimEnd()).join("\n\n") +
      "\n";
    if (check) {
      if (!readFileSync(path).equals(Buffer.from(contents)))
        throw Error("Runtime access SQL drift: " + name);
    } else {
      writeFileSync(path, contents);
    }
  }
}
console.log("Verified DB-ACCESS-001 offline SQL artifacts.");
