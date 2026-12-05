# Run locally outside the Windows sandbox after the owner-verified recovery checkpoint.
param([switch] $ResumeAdr26)

$ErrorActionPreference = 'Stop'

$repo = if ($PSScriptRoot) { (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path }
        else { (Get-Location).Path }
$initial = '20261201000100_db001_initial'
$adr26 = '20261202000100_adr26_guarded_writes'
$f02 = '20261203000100_db_r06_refresh_eligibility'
$checkpoint = 'ProductFlow_Dev_R08_f09de022cf2742049f74e27eab9c6f8e'
$hashes = [ordered]@{
    $initial = 'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'
    $adr26 = '87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'
    $f02 = '284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a'
}

$ownerGate = @'
SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
IF SESSIONPROPERTY('ANSI_NULLS') <> 1 OR SESSIONPROPERTY('ANSI_PADDING') <> 1
    OR SESSIONPROPERTY('ANSI_WARNINGS') <> 1 OR SESSIONPROPERTY('ARITHABORT') <> 1
    OR SESSIONPROPERTY('CONCAT_NULL_YIELDS_NULL') <> 1 OR SESSIONPROPERTY('QUOTED_IDENTIFIER') <> 1
    OR SESSIONPROPERTY('NUMERIC_ROUNDABORT') <> 0
    THROW 51531, 'Required index session settings were not established.', 1;
IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY('ServerName')),N'') COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
    OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'
    OR ISNULL(TRY_CONVERT(int,SERVERPROPERTY('ProductMajorVersion')),0) <> 16
    OR ISNULL(TRY_CONVERT(bigint,SERVERPROPERTY('EditionID')),0) NOT IN (-2117995310,1804890536,1872460670)
    OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0) <> 1 OR SUSER_SNAME() <> ORIGINAL_LOGIN() OR @@TRANCOUNT <> 0
    OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections
        WHERE session_id=@@SPID AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
    THROW 51520, 'Expected the exact primary direct owner session over encrypted TCP.', 1;
'@

# Each database operation starts in the primary catalog and fails on a SQLCMD error.
function Invoke-PrimarySql([string] $sql) {
    $batch = ":ON ERROR EXIT`n" + $ownerGate + "`nGO`n" + $sql
    $batch | & sqlcmd -S 'tcp:c23018\MYSQL' -d 'ProductFlow_Dev' -U $ownerLogin `
        -N -I -l 15 -b -V 11 -r 1
    if ($LASTEXITCODE -ne 0) { throw 'A primary SQL gate or batch failed.' }
}

# A check compares the entire history set and rejects incomplete or rolled-back rows.
function Get-HistoryCheck([int] $count) {
    $names = @($hashes.Keys | Select-Object -First $count)
    $check = "IF (SELECT COUNT_BIG(*) FROM dbo._prisma_migrations) <> $count`n    THROW 51521, 'Unexpected migration history row count.', 1;`n"
    foreach ($name in $names) {
        $check += @"
IF NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations
   WHERE migration_name COLLATE Latin1_General_100_BIN2 = N'$name'
     AND checksum COLLATE Latin1_General_100_BIN2 = N'$($hashes[$name])'
     AND finished_at IS NOT NULL AND rolled_back_at IS NULL)
    THROW 51522, 'Migration history checksum or completion state differs.', 1;

"@
    }
    return $check
}

# Compare stored module text to the exact approved file batch, ignoring line endings,
# trailing whitespace and only the CREATE/ALTER verb that SQL Server preserves.
function Get-RefreshHash([string] $migration) {
    $file = [IO.File]::ReadAllText((Join-Path $repo "docs/database/migrations/$migration/migration.sql"))
    $module = @($file -split '(?m)^\s*GO\s*$' | ForEach-Object {
        [regex]::Match($_, '(?m)^(?:CREATE|ALTER) PROCEDURE guarded\.RotateRefresh\b[\s\S]*$')
    } | Where-Object Success)
    if ($module.Count -ne 1) { throw 'Expected one approved RotateRefresh definition.' }
    $body = $module[0].Value.Trim().Replace("`r`n", "`n") -replace '^(?:CREATE|ALTER) ', ''
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::Unicode.GetBytes($body))).Replace('-', '') }
    finally { $sha.Dispose() }
}

# Hashes the catalog definition with the same normalization as Get-RefreshHash.
function Get-RefreshCheck([string] $expectedHash) {
    return @"
DECLARE @spacing nvarchar(4)=N' '+NCHAR(9)+NCHAR(10)+NCHAR(13);
DECLARE @module nvarchar(max)=TRIM(@spacing FROM REPLACE(
    OBJECT_DEFINITION(OBJECT_ID(N'guarded.RotateRefresh',N'P')),NCHAR(13)+NCHAR(10),NCHAR(10)));
IF LEFT(@module,11)=N'-- GWP-016'+NCHAR(10) SET @module=TRIM(@spacing FROM SUBSTRING(@module,12,LEN(@module)));
IF @module LIKE N'CREATE PROCEDURE %' OR @module LIKE N'ALTER PROCEDURE %'
    SET @module=SUBSTRING(@module,CHARINDEX(N' ',@module)+1,LEN(@module));
IF @module IS NULL OR HASHBYTES('SHA2_256',@module) <> 0x$expectedHash
    THROW 51523, 'Stored RotateRefresh differs from the expected definition.', 1;
"@
}

# Reconciles history using the pinned local CLI and reports only a sanitized outcome.
function Invoke-PrismaGate([ValidateSet('preflight','resolve','status')] [string] $mode, [string] $migration = '') {
    @'
const { spawnSync } = require('node:child_process');
const [mode, migration] = process.argv.slice(2);
const command = mode === 'resolve' ? ['resolve', '--applied', migration] : ['status'];
const child = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', ...command,
  '--config', 'docs/database/prisma.execution.config.mjs'], {
  encoding: 'utf8', timeout: 60000,
  env: { ...process.env, CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1' },
});
const output = (child.stdout ?? '') + '\n' + (child.stderr ?? '');
const pending = output.split(/\r?\n/).map(line => line.trim())
  .filter(line => /^\d{14}_[a-z0-9_]+$/.test(line));
const expected = ['20261202000100_adr26_guarded_writes', '20261203000100_db_r06_refresh_eligibility'];
const pass = mode === 'preflight'
  ? child.status === 1 && /have not yet been applied/i.test(output) && JSON.stringify(pending) === JSON.stringify(expected)
  : child.status === 0 && (mode === 'resolve' || /up to date/i.test(output));
if (!pass) {
  console.error('Prisma gate failed: ' + mode + ' (' + (output.match(/\bP\d{4}\b/)?.[0] ?? child.error?.code ?? 'unexpected status') + ').');
  process.exitCode = 1;
} else {
  console.log('Prisma ' + mode + ' verified' + (migration ? ' for ' + migration : '') + '.');
}
'@ | & node - $mode $migration
    if ($LASTEXITCODE -ne 0) { throw 'Prisma migration history gate failed.' }
}

# Supply the read-only target marker in the same SQLCMD session as the approved artifact.
function Invoke-GuardedArtifact([string] $path) {
    Invoke-PrimarySql @"
EXEC sys.sp_set_session_context @key=N'ADR26_approved_target', @value=N'ProductFlow_Dev', @read_only=1;
GO
:r $path
GO
"@
}

$phase = 'offline prerequisites'
$ownerSecret = $null
$ownerPointer = [IntPtr]::Zero
$ownerPassword = $null
foreach ($name in 'PRODUCT_FLOW_DB_EXEC_URL','SQLCMDPASSWORD') {
    if (Test-Path -LiteralPath "Env:\$name") { throw "Start a fresh PowerShell process without $name." }
}
if ($env:SQLCMDINI) { throw 'Start a fresh PowerShell process without a SQLCMD startup script.' }
Push-Location -LiteralPath $repo
try {
    $null = Get-Command sqlcmd -CommandType Application
    @'
if (require('prisma/package.json').version !== '7.8.0') process.exit(1);
require('./scripts/bootstrap-primary-credentials.cjs').approvedHashes();
'@ | & node -
    if ($LASTEXITCODE -ne 0) { throw 'Expected Prisma 7.8.0 and all 15 approved hashes.' }
    foreach ($name in $hashes.Keys) {
        $actual = (Get-FileHash -LiteralPath "docs/database/migrations/$name/migration.sql" -Algorithm SHA256).Hash
        if ($actual -ine $hashes[$name]) { throw "Migration checksum mismatch for $name." }
    }
    $beforeRefresh = Get-RefreshHash $adr26
    $afterRefresh = Get-RefreshHash $f02
    $null = Get-Item -LiteralPath 'data/local/synthetic-password-hashes.json'
    if ((Read-Host 'With the verified checkpoint preserved and all application writers still stopped, type ProductFlow_Dev') -cne 'ProductFlow_Dev') {
        throw 'Confirmation of primary write quiescence is required.'
    }
    $ownerLogin = Read-Host 'Approved direct SQL Server owner login'
    if ($ownerLogin -notmatch '^[A-Za-z0-9_.@-]+$') { throw 'Unexpected SQL owner login format.' }
    $ownerSecret = Read-Host 'Owner password' -AsSecureString
    $ownerPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($ownerSecret)
    $ownerPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ownerPointer)
    if (-not $ownerPassword -or $ownerPassword -match '[{}\r\n]') { throw 'Unexpected password format for the approved JDBC connection.' }
    $env:PRODUCT_FLOW_DB_EXEC_URL = 'sqlserver://c23018\MYSQL;database=ProductFlow_Dev;schema=dbo;' +
        "user=$ownerLogin;password={$ownerPassword};encrypt=true;trustServerCertificate=false"
    $env:SQLCMDPASSWORD = $ownerPassword
    $ownerPassword = $null
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ownerPointer)
    $ownerPointer = [IntPtr]::Zero

    $phase = 'starting primary state and recovery evidence'
    $runtimeGate = if ($ResumeAdr26) {
        @'
IF NOT EXISTS (SELECT 1 FROM sys.sql_logins WHERE name=N'ProductFlow_App' AND is_disabled=1
    AND default_database_name=N'ProductFlow_Dev' AND is_policy_checked=1 AND is_expiration_checked=0)
    OR NOT EXISTS (SELECT 1 FROM sys.server_permissions WHERE grantee_principal_id=SUSER_ID(N'ProductFlow_App')
        AND class=100 AND permission_name=N'VIEW ANY DATABASE' AND state='D')
    OR NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name=N'ProductFlow_App'
        AND sid=SUSER_SID(N'ProductFlow_App') AND type='S')
    OR NOT EXISTS (SELECT 1 FROM sys.database_role_members
        WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime')
          AND member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App'))
    OR (SELECT COUNT(*) FROM sys.database_role_members
        WHERE role_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime')
           OR member_principal_id=DATABASE_PRINCIPAL_ID(N'ProductFlow_App')) <> 1
    THROW 51532, 'Committed primary runtime mapping does not match the resume prerequisites.', 1;
'@
    } else {
        @'
IF DATABASE_PRINCIPAL_ID(N'ProductFlow_Runtime') IS NOT NULL OR DATABASE_PRINCIPAL_ID(N'ProductFlow_App') IS NOT NULL
    THROW 51533, 'The primary runtime mapping already exists. Verify it before using the resume switch.', 1;
'@
    }
    Invoke-PrimarySql ((Get-HistoryCheck 1) + @"
IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations') <> 41
   OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo')) <> 72
   OR SCHEMA_ID(N'guarded') IS NOT NULL OR OBJECT_ID(N'dbo.guarded_operation_receipts') IS NOT NULL
   OR COL_LENGTH(N'dbo.recovery_grants',N'challenge_id') IS NOT NULL
   OR COL_LENGTH(N'dbo.recovery_grants',N'binding_hash') IS NOT NULL
   OR COL_LENGTH(N'dbo.recovery_grants',N'binding_key_version') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter') IS NOT NULL
    THROW 51524, 'Expected the original primary physical schema. Inspect any partial deployment before retrying.', 1;
$runtimeGate
IF DB_ID(N'$checkpoint') IS NULL OR NOT EXISTS (
   SELECT 1 FROM msdb.dbo.restorehistory r JOIN msdb.dbo.backupset b ON b.backup_set_id=r.backup_set_id
   WHERE r.destination_database_name=N'$checkpoint' AND b.database_name=N'ProductFlow_Dev'
     AND b.has_backup_checksums=1 AND b.is_copy_only=1 AND b.type='D')
    THROW 51525, 'The recorded checksummed primary rehearsal is missing.', 1;
IF EXISTS (SELECT 1 FROM sys.dm_exec_sessions WHERE is_user_process=1 AND session_id<>@@SPID
   AND (database_id=DB_ID() OR original_login_name IN (N'ProductFlow_App',N'ProductFlow_GuardedWriter')))
    THROW 51526, 'Keep primary writers stopped and close restricted login sessions.', 1;
IF (SELECT COUNT(*) FROM sys.sql_logins WHERE name IN (N'ProductFlow_App',N'ProductFlow_GuardedWriter')) <> 2
    THROW 51527, 'Expected the two existing restricted SQL logins.', 1;
SELECT name,is_disabled,default_database_name FROM sys.sql_logins
WHERE name IN (N'ProductFlow_App',N'ProductFlow_GuardedWriter');
"@)
    Invoke-PrismaGate preflight

    if (-not $ResumeAdr26) {
        $phase = 'primary runtime mapping'
        Invoke-PrimarySql @'
ALTER LOGIN [ProductFlow_App] DISABLE;
GO
:r docs/database/ssms/access/01-configure-runtime-login.sql
GO
:r docs/database/ssms/access/02-assign-runtime-role.sql
GO
'@
    }

    $phase = 'ADR-26 deployment and physical verification'
    Invoke-GuardedArtifact "docs/database/migrations/$adr26/migration.sql"
    $grantSql = Get-Content -LiteralPath 'docs/database/ssms/guarded/05-assign-cutover-permissions.sql' -Raw
    $entryPoints = @([regex]::Matches($grantSql, 'GRANT EXECUTE ON OBJECT::guarded\.([A-Za-z][A-Za-z0-9]+) TO \[ProductFlow_GuardedExecutor\]') |
        ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
    if ($entryPoints.Count -ne 25) { throw 'Expected the 25 approved public entry points.' }
    $values = ($entryPoints | ForEach-Object { "(N'guarded.$_')" }) -join ','
    Invoke-PrimarySql ((Get-HistoryCheck 1) + @"
IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id=SCHEMA_ID(N'dbo') AND name<>N'_prisma_migrations') <> 42
   OR (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id=SCHEMA_ID(N'dbo')) <> 73
   OR EXISTS (SELECT 1 FROM (VALUES $values) AS p(name) WHERE OBJECT_ID(p.name,N'P') IS NULL)
   OR (SELECT COUNT(*) FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.guarded_operation_receipts')) <> 12
   OR NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name=N'FK_recovery_grants_challenge_id'
                    AND parent_object_id=OBJECT_ID(N'dbo.recovery_grants')
                    AND referenced_object_id=OBJECT_ID(N'dbo.otp_challenges') AND is_not_trusted=0 AND is_disabled=0)
   OR EXISTS (SELECT 1 FROM dbo.recovery_grants WHERE challenge_id IS NULL AND consumed_at IS NULL)
    THROW 51528, 'ADR-26 primary inventory, recovery binding or legacy retirement mismatch.', 1;
"@)
    Invoke-PrimarySql (Get-RefreshCheck $beforeRefresh)
    $phase = 'ADR-26 history and approved synthetic enrollment'
    Invoke-PrismaGate resolve $adr26
    Invoke-PrimarySql (Get-HistoryCheck 2)
    & node --env-file-if-exists=.env.local scripts/bootstrap-primary-credentials.cjs --apply-primary
    if ($LASTEXITCODE -ne 0) { throw 'Primary synthetic enrollment failed.' }

    $phase = 'F02 deployment and history'
    Invoke-PrimarySql ((Get-HistoryCheck 2) + (Get-RefreshCheck $beforeRefresh))
    Invoke-GuardedArtifact "docs/database/migrations/$f02/migration.sql"
    Invoke-PrimarySql (Get-RefreshCheck $afterRefresh)
    Invoke-PrismaGate resolve $f02
    Invoke-PrimarySql ((Get-HistoryCheck 3) + 'SELECT migration_name,checksum FROM dbo._prisma_migrations ORDER BY migration_name;')
    Invoke-PrismaGate status

    $phase = 'primary guarded permission assignment'
    Invoke-GuardedArtifact 'docs/database/ssms/guarded/05-assign-cutover-permissions.sql'
    Invoke-PrimarySql @"
DECLARE @executor int=DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedExecutor');
IF @executor IS NULL OR (SELECT COUNT(*) FROM sys.database_permissions
  WHERE grantee_principal_id=@executor AND permission_name=N'EXECUTE' AND state='G' AND class=1 AND minor_id=0) <> 25
  OR EXISTS (SELECT 1 FROM (VALUES $values) AS p(name)
    WHERE NOT EXISTS (SELECT 1 FROM sys.database_permissions d
      WHERE d.grantee_principal_id=@executor AND d.permission_name=N'EXECUTE' AND d.state='G'
        AND d.class=1 AND d.minor_id=0 AND d.major_id=OBJECT_ID(p.name,N'P')))
    THROW 51529, 'The guarded executor does not have the 25 approved individual grants.', 1;
"@
    Write-Output 'PASS DB-R08 primary mapping, ADR-26, synthetic enrollment, F02, history and guarded grants. Keep application writers quiesced for effective permission and cutover checks.'
}
catch {
    Write-Error -ErrorAction Continue "DB-R08 stopped during $phase. $($_.Exception.Message) Keep writes quiesced. Inspect live state before any retry."
    throw
}
finally {
    Remove-Item -LiteralPath Env:\PRODUCT_FLOW_DB_EXEC_URL -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath Env:\SQLCMDPASSWORD -ErrorAction SilentlyContinue
    $ownerPassword = $null
    if ($ownerPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ownerPointer) }
    if ($null -ne $ownerSecret) { $ownerSecret.Dispose() }
    Pop-Location
}
