# Run locally in a fresh PowerShell session from the repository root.
param([Parameter(Mandatory = $true)] [ValidateSet('ConfigureAccess','FinalBackup')] [string] $Phase)

$ErrorActionPreference = 'Stop'
if ($env:SQLCMDPASSWORD -or $env:PRODUCT_FLOW_DB_EXEC_URL -or $env:SQLCMDINI) {
    throw 'Use a fresh shell without an owner credential or SQLCMD startup script.'
}
$null = Get-Command sqlcmd -CommandType Application
if ($Phase -eq 'FinalBackup') {
    $gate = 'After both restricted TLS connections, workflow and fail-closed checks, and Admin UAT pass, stop the test process and type ProductFlow_Dev'
} else {
    $gate = 'With application writers stopped and restricted sessions closed, type ProductFlow_Dev'
}
if ((Read-Host $gate) -cne 'ProductFlow_Dev') { throw 'Required cutover confirmation was not supplied.' }
$ownerLogin = Read-Host 'Approved direct SQL Server owner login'
if ($ownerLogin -notmatch '^[A-Za-z0-9_.@-]+$') { throw 'Unexpected SQL owner login format.' }

$ownerGate = @'
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')),N'') COLLATE Latin1_General_100_CI_AS_SC<>N'c23018\MYSQL'
    OR DB_NAME() COLLATE Latin1_General_100_BIN2<>N'ProductFlow_Dev'
    OR ISNULL(TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),0)<>16
    OR ISNULL(TRY_CONVERT(bigint,SERVERPROPERTY('EditionID')),0) NOT IN (-2117995310,1804890536,1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0)<>1 OR SUSER_SNAME()<>ORIGINAL_LOGIN() OR @@TRANCOUNT<>0
    OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections
        WHERE session_id=@@SPID AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
    THROW 51540, 'Expected the exact primary direct owner session over encrypted TCP.', 1;
IF EXISTS(SELECT 1 FROM sys.dm_exec_sessions WHERE is_user_process=1 AND session_id<>@@SPID
    AND (database_id=DB_ID() OR original_login_name IN (N'ProductFlow_App',N'ProductFlow_GuardedWriter')))
    THROW 51541, 'Stop application writers and close restricted sessions.', 1;
IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations')<>42
    OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo'))<>73
    OR (SELECT COUNT(*) FROM sys.database_permissions WHERE grantee_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor')
        AND class=1 AND minor_id=0 AND permission_name=N'EXECUTE' AND state='G')<>25
    THROW 51542, 'Expected the verified primary schema and guarded grants.', 1;
IF (SELECT COUNT(*) FROM dbo._prisma_migrations)<>3 OR EXISTS (
    SELECT name,checksum FROM (VALUES
      (N'20261201000100_db001_initial',N'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'),
      (N'20261202000100_adr26_guarded_writes',N'87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'),
      (N'20261203000100_db_r06_refresh_eligibility',N'284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a')) expected(name,checksum)
    EXCEPT SELECT migration_name COLLATE Latin1_General_100_BIN2,checksum COLLATE Latin1_General_100_BIN2
      FROM dbo._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)
    THROW 51543, 'The three approved completed history rows are required.', 1;
DECLARE @ids table(id int PRIMARY KEY);
INSERT @ids SELECT principal_id FROM sys.sql_logins WHERE name IN (N'ProductFlow_App',N'ProductFlow_GuardedWriter');
IF (SELECT COUNT(*) FROM @ids)<>2
    OR EXISTS (SELECT 1 FROM sys.server_role_members WHERE member_principal_id IN (SELECT id FROM @ids))
    OR EXISTS (SELECT 1 FROM sys.server_principals WHERE owning_principal_id IN (SELECT id FROM @ids))
    OR EXISTS (SELECT 1 FROM sys.databases WHERE owner_sid IN (SUSER_SID(N'ProductFlow_App'),SUSER_SID(N'ProductFlow_GuardedWriter')))
    OR EXISTS (SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id IN (SELECT id FROM @ids)
      AND NOT (class=100 AND ((permission_name=N'CONNECT SQL' AND state='G') OR (permission_name=N'VIEW ANY DATABASE' AND state='D'))))
    OR EXISTS (SELECT 1 FROM sys.linked_logins WHERE server_id<>0
      AND (local_principal_id=0 OR local_principal_id IN (SELECT id FROM @ids)))
    OR EXISTS (SELECT 1 FROM sys.databases WHERE database_id=DB_ID() AND (is_trustworthy_on=1 OR is_db_chaining_on=1))
    OR EXISTS (SELECT 1 FROM sys.configurations WHERE name IN (N'cross db ownership chaining',N'Ad Hoc Distributed Queries') AND value_in_use<>0)
    THROW 51544, 'Restricted login or cross-database security boundary differs.', 1;
IF NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime')
    AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App'))
    OR NOT EXISTS (SELECT 1 FROM sys.database_role_members WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor')
    AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter'))
    THROW 51545, 'The primary restricted database mappings are required.', 1;
'@

$enabledGate = @'
IF (SELECT COUNT(*) FROM sys.sql_logins l
    WHERE l.name IN (N'ProductFlow_App',N'ProductFlow_GuardedWriter')
      AND l.default_database_name=N'ProductFlow_Dev' AND l.is_disabled=0
      AND l.is_policy_checked=1 AND l.is_expiration_checked=0
      AND EXISTS (SELECT 1 FROM sys.server_permissions p WHERE p.grantee_principal_id=l.principal_id
         AND p.class=100 AND p.permission_name=N'VIEW ANY DATABASE' AND p.state='D')) <> 2
    THROW 51546, 'Expected both enabled and restricted primary logins with discovery denial.', 1;
'@

$secret = $null
$pointer = [IntPtr]::Zero
try {
    $secret = Read-Host 'Owner password' -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    $env:SQLCMDPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    if (-not $env:SQLCMDPASSWORD) { throw 'Owner password is required.' }
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $pointer = [IntPtr]::Zero

    if ($Phase -eq 'ConfigureAccess') {
        $action = @'
-- Deny only the two mapped users in the former application target. Retain the users and data.
BEGIN TRY
    BEGIN TRANSACTION;
    EXEC [ProductFlow_Dev_ADR26_Isolated].sys.sp_executesql N'
        IF DB_NAME() COLLATE Latin1_General_100_BIN2<>N''ProductFlow_Dev_ADR26_Isolated''
           OR (SELECT COUNT(*) FROM sys.database_principals WHERE type=N''S'' AND
              ((name=N''ProductFlow_App'' AND sid=SUSER_SID(N''ProductFlow_App'')) OR
               (name=N''ProductFlow_GuardedWriter'' AND sid=SUSER_SID(N''ProductFlow_GuardedWriter''))))<>2
            THROW 51547, ''Unexpected former target or restricted mapping.'', 1;
        IF NOT EXISTS (SELECT 1 FROM sys.database_permissions WHERE class=0 AND permission_name=N''CONNECT''
            AND grantee_principal_id=DATABASE_PRINCIPAL_ID(N''ProductFlow_App'') AND state=''D'')
            DENY CONNECT TO [ProductFlow_App];
        IF NOT EXISTS (SELECT 1 FROM sys.database_permissions WHERE class=0 AND permission_name=N''CONNECT''
            AND grantee_principal_id=DATABASE_PRINCIPAL_ID(N''ProductFlow_GuardedWriter'') AND state=''D'')
            DENY CONNECT TO [ProductFlow_GuardedWriter];';
    EXEC [master].sys.sp_executesql N'
        IF DB_NAME() COLLATE Latin1_General_100_BIN2<>N''master''
            THROW 51549, ''Server login configuration requires master context.'', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_logins WHERE name=N''ProductFlow_GuardedWriter''
            AND (default_database_name<>N''ProductFlow_Dev'' OR is_policy_checked<>1 OR is_expiration_checked<>0))
            ALTER LOGIN [ProductFlow_GuardedWriter] WITH DEFAULT_DATABASE=[ProductFlow_Dev], CHECK_POLICY=ON, CHECK_EXPIRATION=OFF;
        IF NOT EXISTS (SELECT 1 FROM sys.server_permissions WHERE class=100 AND permission_name=N''VIEW ANY DATABASE''
            AND grantee_principal_id=SUSER_ID(N''ProductFlow_GuardedWriter'') AND state=''D'')
            DENY VIEW ANY DATABASE TO [ProductFlow_GuardedWriter];
        IF EXISTS (SELECT 1 FROM sys.sql_logins WHERE name=N''ProductFlow_App'' AND is_disabled=1)
            ALTER LOGIN [ProductFlow_App] ENABLE;';
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
'@ + "`n" + $enabledGate + @'

SELECT name, is_disabled, default_database_name FROM sys.sql_logins
WHERE name IN (N'ProductFlow_App',N'ProductFlow_GuardedWriter');
'@
    } else {
        $run = [Guid]::NewGuid().ToString('N')
        $action = $enabledGate + @"

DECLARE @dir nvarchar(4000)=CONVERT(nvarchar(4000),SERVERPROPERTY('InstanceDefaultBackupPath'));
IF NULLIF(@dir,N'') IS NULL THROW 51548, 'Expected the approved instance backup directory.', 1;
DECLARE @backup nvarchar(4000)=@dir+CASE WHEN RIGHT(@dir,1) IN (N'\',N'/') THEN N'' ELSE N'\' END
  +N'ProductFlow_Dev_R08_Final_$run.bak';
BACKUP DATABASE [ProductFlow_Dev] TO DISK=@backup WITH COPY_ONLY,CHECKSUM,NOINIT,STOP_ON_ERROR,STATS=10;
RESTORE VERIFYONLY FROM DISK=@backup WITH FILE=1,CHECKSUM,STOP_ON_ERROR;
SELECT @backup AS verified_final_backup;
"@
    }
    (":ON ERROR EXIT`n" + $ownerGate + "`n" + $action) |
        & sqlcmd -S 'tcp:c23018\MYSQL' -d 'ProductFlow_Dev' -U $ownerLogin -N -I -l 15 -b -V 11 -r 1
    if ($LASTEXITCODE -ne 0) { throw 'DB-R08 gate failed. Keep writes quiesced and preserve the error output.' }
    Write-Output "PASS DB-R08 $Phase."
} finally {
    Remove-Item -LiteralPath Env:\SQLCMDPASSWORD -ErrorAction SilentlyContinue
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    if ($null -ne $secret) { $secret.Dispose() }
}
