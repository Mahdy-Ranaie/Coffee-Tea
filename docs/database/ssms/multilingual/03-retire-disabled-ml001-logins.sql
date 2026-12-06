-- Owner-operated only, after explicit approval of the two December 6 remnants.
:ON ERROR EXIT
USE [ProductFlow_Dev_ADR26_Isolated];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY(N'ServerName')),N'')
       COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR ORIGINAL_LOGIN() <> N'sa' OR SUSER_SNAME() <> ORIGINAL_LOGIN()
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0) <> 1 OR @@TRANCOUNT <> 0
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID
       AND net_transport=N'Shared memory')
    THROW 51535, 'Unexpected isolated cleanup owner session.', 1;

DECLARE @logins table (name sysname PRIMARY KEY, sid binary(16) NOT NULL, create_date datetime NOT NULL);
INSERT @logins VALUES
    (N'ProductFlow_ML001_Runtime',0xDD87E144D76E414A963667E7BED522E9,CONVERT(datetime,'2026-12-06T06:32:56.040',126)),
    (N'ProductFlow_ML001_GuardedWriter',0xA82F69AD1E4144ED83E647C9638399F9,CONVERT(datetime,'2026-12-06T06:32:56.043',126));
BEGIN TRANSACTION;
IF EXISTS(
    SELECT 1 FROM sys.server_principals p JOIN @logins l
      ON p.name COLLATE Latin1_General_100_BIN2=l.name COLLATE Latin1_General_100_BIN2
    WHERE p.type<>N'S' OR p.is_disabled<>1
      OR p.sid<>l.sid OR p.create_date<>l.create_date
      OR p.default_database_name COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev_ADR26_Isolated'
) THROW 51535, 'A remaining login does not match the reviewed disabled identity.', 2;
DECLARE @runtime varbinary(85)=SUSER_SID(N'ProductFlow_ML001_Runtime'),
        @writer varbinary(85)=SUSER_SID(N'ProductFlow_ML001_GuardedWriter'),
        @runtimeId int=SUSER_ID(N'ProductFlow_ML001_Runtime'),
        @writerId int=SUSER_ID(N'ProductFlow_ML001_GuardedWriter');
IF EXISTS(SELECT 1 FROM sys.databases WHERE state<>0 OR user_access<>0 OR ISNULL(HAS_DBACCESS(name),0)<>1)
    THROW 51535, 'One or more databases cannot be checked for remaining mappings.', 3;
IF EXISTS(SELECT 1 FROM sys.dm_exec_sessions
    WHERE security_id IN(@runtime,@writer) OR original_security_id IN(@runtime,@writer))
   OR EXISTS(SELECT 1 FROM sys.server_role_members
      WHERE member_principal_id IN(@runtimeId,@writerId) OR role_principal_id IN(@runtimeId,@writerId))
   OR EXISTS(SELECT 1 FROM sys.server_principals WHERE owning_principal_id IN(@runtimeId,@writerId))
   OR EXISTS(SELECT 1 FROM sys.endpoints WHERE principal_id IN(@runtimeId,@writerId))
   OR EXISTS(SELECT 1 FROM sys.databases WHERE owner_sid IN(@runtime,@writer))
   OR EXISTS(SELECT 1 FROM msdb.dbo.sysjobs WHERE owner_sid IN(@runtime,@writer))
   OR EXISTS(SELECT 1 FROM sys.linked_logins WHERE server_id<>0 AND local_principal_id IN(@runtimeId,@writerId))
   OR EXISTS(SELECT 1 FROM sys.server_principal_credentials WHERE principal_id IN(@runtimeId,@writerId))
   OR EXISTS(SELECT 1 FROM sys.server_permissions
      WHERE grantor_principal_id IN(@runtimeId,@writerId)
         OR (grantee_principal_id IN(@runtimeId,@writerId)
             AND NOT (class=100 AND permission_name=N'CONNECT SQL' AND state=N'G'
                 AND grantor_principal_id=SUSER_ID(N'sa'))))
    THROW 51535, 'Sessions, ownership, mappings or unexpected server rights remain.', 4;

DECLARE @checks nvarchar(max);
SELECT @checks=STRING_AGG(CONVERT(nvarchar(max),N'
IF EXISTS (SELECT 1 FROM '+QUOTENAME(name)+N'.sys.database_principals
    WHERE sid IN(@runtime,@writer) OR name COLLATE Latin1_General_100_BIN2
      IN(N''ProductFlow_ML001_Runtime'',N''ProductFlow_ML001_GuardedWriter''))
    THROW 51535, ''A temporary database principal remains. Review its dependencies.'', 5;'),NCHAR(10))
FROM sys.databases;
EXEC sys.sp_executesql @checks,N'@runtime varbinary(85), @writer varbinary(85)',@runtime,@writer;
USE [master];
IF SUSER_ID(N'ProductFlow_ML001_Runtime') IS NOT NULL DROP LOGIN [ProductFlow_ML001_Runtime];
IF SUSER_ID(N'ProductFlow_ML001_GuardedWriter') IS NOT NULL DROP LOGIN [ProductFlow_ML001_GuardedWriter];
IF SUSER_ID(N'ProductFlow_ML001_Runtime') IS NOT NULL OR SUSER_ID(N'ProductFlow_ML001_GuardedWriter') IS NOT NULL
    THROW 51535, 'A reviewed login remains after cleanup.', 6;
COMMIT TRANSACTION;
USE [ProductFlow_Dev_ADR26_Isolated];
SELECT N'Reviewed disabled temporary logins are absent' AS result;
GO
