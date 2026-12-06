-- Run only in the verified direct sa Shared Memory SSMS session with isolated writers stopped.
:ON ERROR EXIT
USE [ProductFlow_Dev_ADR26_Isolated];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY(N'ServerName')),N'')
       COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR COALESCE(TRY_CONVERT(int,SERVERPROPERTY(N'ProductMajorVersion')),0)<>16
   OR COALESCE(TRY_CONVERT(bigint,SERVERPROPERTY(N'EditionID')),0)
      NOT IN (-2117995310,1804890536,1872460670)
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ORIGINAL_LOGIN() <> N'sa' OR SUSER_SNAME() <> ORIGINAL_LOGIN()
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0) <> 1 OR @@TRANCOUNT <> 0
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID
       AND net_transport=N'Shared memory')
   OR NOT EXISTS (SELECT 1 FROM sys.databases WHERE database_id=DB_ID()
       AND compatibility_level=160 AND is_db_chaining_on=0 AND is_trustworthy_on=0)
   OR EXISTS (SELECT 1 FROM sys.configurations
       WHERE name=N'cross db ownership chaining' AND value_in_use<>0)
    THROW 51536, 'Unexpected isolated owner session or isolation settings.', 1;

DECLARE @app sysname=N'ProductFlow_ML001_Runtime',
        @oldWriter sysname=N'ProductFlow_ML001_GuardedWriter';
DECLARE @appId int=DATABASE_PRINCIPAL_ID(@app), @oldId int=DATABASE_PRINCIPAL_ID(@oldWriter),
        @runtimeRole int=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime'),
        @executorRole int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor');
DECLARE @otherDatabases table (name sysname PRIMARY KEY);
DECLARE @procedures table (name nvarchar(257) PRIMARY KEY);
DECLARE @impersonating bit=0, @verified bit=0;

BEGIN TRY
    BEGIN TRANSACTION;
    IF (SELECT COUNT(*) FROM sys.sql_logins
        WHERE name IN(@app,@oldWriter) AND default_database_name=DB_NAME()
          AND is_policy_checked=1 AND is_expiration_checked=0)<>2
       OR NOT EXISTS (SELECT 1 FROM sys.sql_logins WHERE name=@app AND is_disabled=0)
       OR (SELECT COUNT(*) FROM sys.database_principals WHERE
           (name=@app AND sid=SUSER_SID(@app) AND type=N'S') OR
           (name=@oldWriter AND sid=SUSER_SID(@oldWriter) AND type=N'S'))<>2
       OR EXISTS (SELECT 1 FROM sys.dm_exec_sessions
           WHERE original_login_name IN(@app,@oldWriter) OR login_name IN(@app,@oldWriter))
       OR EXISTS (SELECT 1 FROM sys.server_role_members
           WHERE member_principal_id IN(SUSER_ID(@app),SUSER_ID(@oldWriter)))
       OR EXISTS (SELECT 1 FROM sys.server_permissions
           WHERE grantee_principal_id IN(SUSER_ID(@app),SUSER_ID(@oldWriter))
             AND NOT (class=100 AND permission_name=N'CONNECT SQL' AND state=N'G'))
       OR EXISTS (SELECT 1 FROM sys.database_permissions
           WHERE grantee_principal_id IN(@appId,@oldId)
             -- CREATE USER records a database CONNECT grant from dbo.
             AND NOT (class=0 AND major_id=0 AND minor_id=0 AND permission_name=N'CONNECT'
                 AND state=N'G' AND grantor_principal_id=DATABASE_PRINCIPAL_ID(N'dbo')))
        THROW 51536, 'Temporary identities, direct permissions or active sessions differ from the approved setup.', 2;

    IF (SELECT COUNT(*) FROM sys.database_permissions WHERE class=0 AND permission_name=N'CONNECT'
        AND state=N'D' AND grantee_principal_id IN(
           DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')))<>2
       OR NOT EXISTS (SELECT 1 FROM sys.database_role_members
           WHERE member_principal_id=@appId AND role_principal_id=@runtimeRole)
       OR NOT EXISTS (SELECT 1 FROM sys.database_role_members
           WHERE member_principal_id=@oldId AND role_principal_id=@executorRole)
       OR EXISTS (SELECT 1 FROM sys.database_role_members WHERE
           (member_principal_id=@appId AND role_principal_id NOT IN(@runtimeRole,@executorRole))
           OR (member_principal_id=@oldId AND role_principal_id<>@executorRole))
        THROW 51536, 'Original denials or existing approved role memberships did not match.', 3;

    IF DB_ID(N'ProductFlow_Dev') IS NULL OR EXISTS (SELECT 1 FROM sys.databases
        WHERE database_id>4 AND database_id<>DB_ID() AND
          (state<>0 OR user_access<>0 OR ISNULL(HAS_DBACCESS(name),0)<>1))
        THROW 51536, 'Primary or unrelated business database isolation cannot be verified.', 4;
    INSERT @otherDatabases SELECT name FROM sys.databases WHERE database_id>4 AND database_id<>DB_ID();

    INSERT @procedures
    SELECT QUOTENAME(s.name)+N'.'+QUOTENAME(p.name)
    FROM sys.database_permissions g JOIN sys.procedures p ON p.object_id=g.major_id
    JOIN sys.schemas s ON s.schema_id=p.schema_id
    WHERE g.grantee_principal_id=@executorRole AND g.class=1 AND g.minor_id=0
      AND g.permission_name=N'EXECUTE' AND g.state=N'G' AND s.name=N'guarded';
    IF @@ROWCOUNT<>25 THROW 51536, 'Expected 25 individual guarded procedure grants.', 5;

    IF NOT EXISTS (SELECT 1 FROM sys.database_role_members
        WHERE member_principal_id=@appId AND role_principal_id=@executorRole)
        ALTER ROLE [ProductFlow_GuardedExecutor] ADD MEMBER [ProductFlow_ML001_Runtime];

    USE [master];
    ALTER LOGIN [ProductFlow_ML001_GuardedWriter] DISABLE;
    USE [ProductFlow_Dev_ADR26_Isolated];
    IF EXISTS (SELECT 1 FROM sys.dm_exec_sessions
       WHERE original_login_name=@oldWriter OR login_name=@oldWriter)
        THROW 51536, 'The former isolated writer still has an active session.', 6;

    EXECUTE AS LOGIN = N'ProductFlow_ML001_Runtime';
    SET @impersonating=1;
    IF USER_NAME()=@app AND IS_ROLEMEMBER(N'ProductFlow_Runtime')=1
       AND IS_ROLEMEMBER(N'ProductFlow_GuardedExecutor')=1
       AND HAS_PERMS_BY_NAME(N'dbo.products',N'OBJECT',N'SELECT')=1
       AND ISNULL(HAS_PERMS_BY_NAME(NULL,N'SERVER',N'CONTROL SERVER'),0)=0
       AND ISNULL(HAS_PERMS_BY_NAME(DB_NAME(),N'DATABASE',N'ALTER'),0)=0
       AND ISNULL(HAS_PERMS_BY_NAME(N'guarded',N'SCHEMA',N'EXECUTE'),0)=0
       AND ISNULL(HAS_PERMS_BY_NAME(N'dbo._prisma_migrations',N'OBJECT',N'SELECT'),0)=0
       AND ISNULL(HAS_PERMS_BY_NAME(N'dbo.roles',N'OBJECT',N'UPDATE',N'title_fa',N'COLUMN'),0)=0
       AND ISNULL(HAS_PERMS_BY_NAME(N'dbo.roles',N'OBJECT',N'UPDATE',N'title_en',N'COLUMN'),0)=0
       AND NOT EXISTS (SELECT 1 FROM @otherDatabases WHERE ISNULL(HAS_DBACCESS(name),1)<>0)
       AND NOT EXISTS (SELECT 1 FROM @procedures WHERE ISNULL(HAS_PERMS_BY_NAME(name,N'OBJECT',N'EXECUTE'),0)<>1)
        SET @verified=1;
    REVERT;
    SET @impersonating=0;
    IF @verified<>1 THROW 51536, 'Single-login effective permissions or business database isolation failed.', 7;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @impersonating=1 REVERT;
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;

SELECT N'PASS' AS isolated_role_assignment,
       @app AS application_login,
       @oldWriter AS disabled_temporary_login,
       (SELECT COUNT(*) FROM @procedures) AS individual_guarded_grants,
       (SELECT COUNT(*) FROM @otherDatabases) AS business_databases_denied;
GO
