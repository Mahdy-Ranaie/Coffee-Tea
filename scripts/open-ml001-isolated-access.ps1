param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Za-z0-9.-]+$')]
    [string] $CertificateHost,
    [Parameter(Mandatory = $true)]
    [ValidateRange(1, 65535)]
    [int] $TcpPort,
    [string] $CaFile
)

$ErrorActionPreference = 'Stop'
$database = 'ProductFlow_Dev_ADR26_Isolated'
$runtime = 'ProductFlow_ML001_Runtime'
$writer = 'ProductFlow_ML001_GuardedWriter'
$environment = @(
    'PRODUCT_FLOW_DB_EXEC_URL', 'PRODUCT_FLOW_DB_RUNTIME_URL', 'PRODUCT_FLOW_DB_GUARDED_WRITER_URL',
    'PRODUCT_FLOW_DB_TARGET', 'PRODUCT_FLOW_PERSISTENCE', 'PRODUCT_FLOW_DB_CA_FILE',
    'PRODUCT_FLOW_ML001_ISOLATED_ACCESS', 'PRODUCT_FLOW_MULTILINGUAL_TITLES',
    'PRODUCT_FLOW_MULTILINGUAL_ROLE_WRITES', 'PRODUCT_FLOW_PLAYWRIGHT_DEV', 'NODE_ENV'
)
$previous = @{}
$environment | ForEach-Object { $previous[$_] = [Environment]::GetEnvironmentVariable($_, 'Process') }

$targetGuard = @'
IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY(N'ServerName')),N'')
       COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR NOT EXISTS (SELECT 1 FROM sys.dm_exec_connections WHERE session_id=@@SPID
       AND net_transport=N'TCP' AND encrypt_option=N'TRUE')
    THROW 51533, 'Unexpected isolated TCP target.', 1;
'@
$ownerGuard = $targetGuard + [Environment]::NewLine + @'
IF ORIGINAL_LOGIN() <> N'sa' OR SUSER_SNAME() <> ORIGINAL_LOGIN()
   OR ISNULL(IS_SRVROLEMEMBER(N'sysadmin'),0) <> 1 OR @@TRANCOUNT <> 0
    THROW 51533, 'Expected the verified isolated direct owner session.', 2;
'@

<# Returns fixed explanations for SQL errors without forwarding provider text. #>
function Get-IsolatedSqlFailureReason([int] $number, [int] $state, [string] $fallback) {
    switch ("$number/$state") {
        '51533/1' { return 'The connection did not match the approved instance, database, or encrypted TCP transport.' }
        '51533/2' { return 'The session was not the direct sysadmin owner session with zero open transactions.' }
        '51534/2' { return 'An unrelated business database is offline or restricted, so isolation is unverified.' }
        '51534/3' { return 'The four completed migration rows or their approved checksums did not match.' }
        '51534/4' { return 'A temporary identity already exists. Use the owner recovery checklist before retrying.' }
        '51534/5' { return 'The original isolated CONNECT denials did not match the expected baseline.' }
        '51534/6' { return 'The restricted session identity, effective privileges, or business database isolation did not pass.' }
        '51534/7' { return 'The effective guarded procedure grants did not match the approved inventory.' }
        '51534/8' { return 'A permission withdrawn from the runtime role is still effective.' }
        '51534/9' { return 'The runtime identity is missing catalog SELECT.' }
        '51534/10' { return 'The committed owner audit for 132 mapped rows and 264 titles was not found exactly once.' }
        '51534/11' { return 'The two temporary logins could not both be confirmed disabled.' }
        '51534/12' { return 'Temporary sessions remain open. Close them before removing the isolated mappings.' }
        '51534/13' { return 'A temporary login or user does not match this run. Review recovery metadata before making changes.' }
    }
    switch ($number) {
        -2 { return 'The SQL Server operation timed out.' }
        53 { return 'The SQL Server endpoint could not be reached. Check the certificate host and current TCP port.' }
        229 { return 'SQL Server denied permission for the operation.' }
        468 { return 'SQL Server reported a collation conflict during the operation.' }
        4060 { return 'SQL Server could not open the requested isolated database for the supplied login.' }
        18456 { return 'SQL Server rejected authentication for the supplied login.' }
        default { return $fallback }
    }
}

<# Captures Node output privately without sending native stderr through PowerShell's error stream. #>
function Invoke-IsolatedOwnerNode([string] $arguments) {
    $start = [System.Diagnostics.ProcessStartInfo]::new()
    $start.FileName = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
    $start.WorkingDirectory = (Get-Location).ProviderPath
    $start.Arguments = $arguments
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $process = [System.Diagnostics.Process]::Start($start)
    try {
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        if (-not $process.WaitForExit(90000)) {
            $process.Kill()
            throw [TimeoutException]::new('Node command timed out.')
        }
        return [pscustomobject]@{
            ExitCode = $process.ExitCode
            Stdout = $stdout.GetAwaiter().GetResult()
            Stderr = $stderr.GetAwaiter().GetResult()
        }
    } finally { $process.Dispose() }
}

<# Validates the pinned CLI's exact completion line after removing terminal color. #>
function Test-IsolatedPrismaStatus($result) {
    $stdout = $result.Stdout -replace '\x1b\[[0-9;]*m', ''
    return ($result.ExitCode -eq 0 -and $stdout -cmatch '(?m)^Database schema is up to date!\r?$')
}

<# Reports a Prisma status failure through fixed reasons and strictly matched Prisma codes. #>
function Format-IsolatedPrismaFailure($result) {
    if ($result.ExitCode -eq 0) {
        return 'ML-ACCESS-01 stopped at Prisma migration status [EXIT-0/STATUS-UNCONFIRMED]. Prisma exited successfully without the expected up-to-date confirmation.'
    }
    $code = "EXIT-$($result.ExitCode)"
    $reason = 'Prisma migrate status exited unsuccessfully.'
    $output = ($result.Stderr + [Environment]::NewLine + $result.Stdout) -replace '\x1b\[[0-9;]*m', ''
    if ($output -cmatch '(?m)^Error(?: code)?:\s*(P[0-9]{4})(?=[:\s]|$)') {
        $prismaCode = $Matches[1]
        $code += "/$prismaCode"
        $reason = switch ($prismaCode) {
            'P1000' { 'Prisma authentication was rejected.' }
            'P1001' { 'Prisma could not reach SQL Server.' }
            'P1002' { 'Prisma timed out when reaching SQL Server.' }
            'P1010' { 'Prisma was denied access to the isolated database.' }
            'P1011' { 'Prisma TLS negotiation or certificate validation failed.' }
            default { 'Prisma reported a structured error.' }
        }
    }
    return "ML-ACCESS-01 stopped at Prisma migration status [$code]. $reason"
}

<# Formats only script-owned labels, fixed reasons and typed numeric error codes. #>
function Format-IsolatedOwnerFailure([string] $operation, [System.Management.Automation.ErrorRecord] $failure, [Nullable[int]] $exitCode, $statusResult) {
    if ($operation -eq 'Prisma migration status' -and $null -ne $statusResult) {
        return Format-IsolatedPrismaFailure $statusResult
    }
    $steps = @{
        'workspace' = 'Could not open the repository root.'
        'process settings' = 'Start a fresh PowerShell without an owner execution URL or SQLCMD overrides.'
        'public CA file' = 'The public certificate file is missing, unreadable, or has an unsupported path.'
        'Prisma version' = 'Node could not confirm the installed Prisma 7.8.0 package.'
        'isolated listener port' = 'Port 3002 is occupied or its availability could not be verified.'
        'owner password prompt' = 'The secure owner password prompt did not complete.'
        'owner TCP connection' = 'Could not open the direct owner connection with certificate validation.'
        'permission baseline' = 'Could not capture the isolated database permissions and role memberships.'
        'permission probe inventory' = 'Could not read the approved 25-procedure and 39-withdrawal inventory.'
        'business database inventory' = 'Could not verify the unrelated business database inventory, including primary.'
        'migration file checksums' = 'A required migration file is missing or its SHA-256 checksum differs.'
        'isolated migration history' = 'Could not verify the four approved history rows.'
        'Prisma owner credential encoding' = 'The supplied owner password could not be encoded for the approved Prisma connection.'
        'Prisma migration status' = 'Prisma did not confirm that the isolated schema is up to date.'
        'temporary identity provisioning' = 'The two isolated identities could not be provisioned.'
        'restricted runtime verification' = 'The temporary runtime connection or effective permission probe failed.'
        'restricted writer verification' = 'The temporary guarded-writer connection or effective permission probe failed.'
        'isolated application configuration' = 'Could not configure the isolated application process.'
        'owner guarded deployment checkpoint' = 'The owner did not confirm the isolated guarded deployment.'
        'live guarded acceptance' = 'The focused guarded acceptance test did not pass.'
        'isolated application launch' = 'Could not launch the isolated application listener.'
        'isolated application acceptance' = 'The owner did not confirm population and application acceptance.'
        'committed population audit' = 'Could not verify the committed isolated population audit.'
        'isolated application shutdown' = 'Could not stop the isolated application process.'
        'temporary identity cleanup' = 'Temporary access cleanup needs the direct owner session.'
        'restored permission baseline' = 'Could not confirm the original isolated permission and role inventories.'
    }
    $reason = $steps[$operation]
    if (-not $reason) { $operation = 'owner workflow'; $reason = 'The operation did not complete.' }
    $code = 'GATE'
    if ($null -ne $exitCode) { $code = "EXIT-$exitCode" }
    for ($cause = $failure.Exception; $null -ne $cause; $cause = $cause.InnerException) {
        if ($cause -is [System.Data.SqlClient.SqlException]) {
            $code = "SQL-$($cause.Number)/STATE-$($cause.State)"
            $reason = Get-IsolatedSqlFailureReason $cause.Number $cause.State $reason
            break
        }
        if ($cause -is [System.Security.Authentication.AuthenticationException]) {
            $code = 'TLS-AUTHENTICATION'
            $reason = 'TLS authentication failed. Verify the trusted certificate chain and matching host name.'
            break
        }
        if ($cause -is [System.ComponentModel.Win32Exception]) {
            $code = "WIN32-$($cause.NativeErrorCode)"
            break
        }
        if ($cause -is [TimeoutException]) {
            $code = 'NATIVE-TIMEOUT'
            $reason = 'The Node command did not complete before the timeout.'
            break
        }
    }
    return "ML-ACCESS-01 stopped at $operation [$code]. $reason"
}

<# Builds a credential-free SQL connection string using canonical ADO.NET keywords. #>
function New-IsolatedOwnerConnectionString([string] $hostName, [int] $port, [string] $catalog) {
    $builder = [System.Data.SqlClient.SqlConnectionStringBuilder]::new()
    $builder['Data Source'] = "tcp:${hostName},${port}"
    $builder['Initial Catalog'] = $catalog
    $builder['Encrypt'] = $true
    $builder['TrustServerCertificate'] = $false
    $builder['Pooling'] = $false
    $builder['Connect Timeout'] = 8
    return $builder.ConnectionString
}

function Connect-Isolated([string] $login, [securestring] $secret) {
    $secret.MakeReadOnly()
    $connectionString = New-IsolatedOwnerConnectionString $CertificateHost $TcpPort $database
    $connection = [System.Data.SqlClient.SqlConnection]::new($connectionString)
    try {
        $connection.Credential = [System.Data.SqlClient.SqlCredential]::new($login, $secret)
        $connection.Open()
        return $connection
    } catch {
        $connection.Dispose()
        throw
    }
}

function Invoke-IsolatedScalar($connection, [string] $sql, [hashtable] $parameters = @{}) {
    $command = $connection.CreateCommand()
    try {
        $command.CommandText = $sql
        $command.CommandTimeout = 25
        foreach ($key in $parameters.Keys) {
            $parameter = $command.Parameters.Add($key, [System.Data.SqlDbType]::NVarChar, -1)
            $parameter.Value = $parameters[$key]
        }
        return $command.ExecuteScalar()
    } finally { $command.Dispose() }
}

function New-IsolatedPassword {
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $bytes = [byte[]]::new(32)
        $generator.GetBytes($bytes)
        return 'Az1!' + ([BitConverter]::ToString($bytes)).Replace('-', '')
    } finally { $generator.Dispose() }
}

function Get-IsolatedBaseline($connection) {
    return Invoke-IsolatedScalar $connection ($ownerGuard + @'

SELECT (
 SELECT JSON_QUERY((SELECT class,major_id,minor_id,grantee_principal_id,grantor_principal_id,type,state
    FROM sys.database_permissions
    ORDER BY class,major_id,minor_id,grantee_principal_id,grantor_principal_id,type,state FOR JSON PATH)) AS permissions,
 JSON_QUERY((SELECT role_principal_id,member_principal_id FROM sys.database_role_members
    ORDER BY role_principal_id,member_principal_id FOR JSON PATH)) AS memberships
 FOR JSON PATH, WITHOUT_ARRAY_WRAPPER
);
'@)
}

function Test-IsolatedApplicationLogin([string] $login, [string] $password, [bool] $isWriter) {
    $connection = Connect-Isolated $login (ConvertTo-SecureString -String $password -AsPlainText -Force)
    try {
        $sql = @'
IF ISNULL(CONVERT(nvarchar(128),SERVERPROPERTY(N'ServerName')),N'')
       COLLATE Latin1_General_100_CI_AS_SC <> N'c23018\MYSQL'
   OR DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev_ADR26_Isolated'
   OR CONNECTIONPROPERTY(N'net_transport') <> N'TCP'
   OR ORIGINAL_LOGIN() <> @login OR SUSER_SNAME() <> ORIGINAL_LOGIN() OR USER_NAME() <> ORIGINAL_LOGIN()
   OR ISNULL(HAS_PERMS_BY_NAME(NULL,N'SERVER',N'CONNECT SQL'),0) <> 1
   OR ISNULL(HAS_PERMS_BY_NAME(NULL,N'SERVER',N'CONTROL SERVER'),0) <> 0
   OR ISNULL(HAS_PERMS_BY_NAME(DB_NAME(),N'DATABASE',N'CONTROL'),0) <> 0
   OR ISNULL(HAS_PERMS_BY_NAME(DB_NAME(),N'DATABASE',N'ALTER'),0) <> 0
   OR ISNULL(HAS_PERMS_BY_NAME(N'guarded',N'SCHEMA',N'EXECUTE'),0) <> 0
   OR ISNULL(HAS_PERMS_BY_NAME(N'dbo._prisma_migrations',N'OBJECT',N'SELECT'),0) <> 0
   OR EXISTS (SELECT 1 FROM OPENJSON(@businessDatabases) WHERE ISNULL(HAS_DBACCESS(value),1) <> 0)
    THROW 51534, 'Restricted connection or business database isolation check failed.', 6;
IF (SELECT COUNT(*) FROM OPENJSON(@procedures) WHERE HAS_PERMS_BY_NAME(value,N'OBJECT',N'EXECUTE')=1)
   <> CASE WHEN @writer=N'1' THEN 25 ELSE 0 END
    THROW 51534, 'Unexpected effective guarded execution grants.', 7;
IF @writer = N'0' AND EXISTS (
    SELECT 1 FROM OPENJSON(@withdrawals)
    WITH (objectName nvarchar(257), columnName sysname, operation sysname)
    WHERE CASE WHEN columnName IS NULL THEN HAS_PERMS_BY_NAME(objectName,N'OBJECT',operation)
               ELSE HAS_PERMS_BY_NAME(objectName,N'OBJECT',operation,columnName,N'COLUMN') END = 1
) THROW 51534, 'Unexpected retained runtime permission.', 8;
IF @writer=N'0' AND ISNULL(HAS_PERMS_BY_NAME(N'dbo.products',N'OBJECT',N'SELECT'),0)<>1
    THROW 51534, 'Catalog SELECT permission is required.', 9;
SELECT 1;
'@
        $null = Invoke-IsolatedScalar $connection $sql @{
            '@login' = $login
            '@writer' = $(if ($isWriter) { '1' } else { '0' })
            '@businessDatabases' = $businessDatabases
            '@procedures' = $procedures
            '@withdrawals' = $withdrawals
        }
        Write-Output "PASS TLS, access isolation and effective permissions for $login."
    } finally { $connection.Dispose() }
}

$owner = $null
$secret = $null
$pointer = [IntPtr]::Zero
$application = $null
$provisionAttempted = $false
$operation = 'workspace'
$locationPushed = $false
$nativeExit = $null
$statusResult = $null
$failureMessage = $null
try {
    Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
    $locationPushed = $true
    $operation = 'process settings'
    if ($previous['PRODUCT_FLOW_DB_EXEC_URL'] -or $env:SQLCMDPASSWORD -or $env:SQLCMDINI) {
        throw 'Unexpected owner process settings.'
    }
    $operation = 'public CA file'
    if ($CaFile) {
        $CaFile = (Resolve-Path -LiteralPath $CaFile).ProviderPath
        if (-not (Test-Path -LiteralPath $CaFile -PathType Leaf)) { throw 'Expected a public certificate file.' }
    }
    if ($CaFile -match '[{};\r\n]') { throw 'Invalid public certificate path.' }
    $operation = 'Prisma version'
    $version = Invoke-IsolatedOwnerNode '-p "require(''./node_modules/prisma/package.json'').version"'
    if ($version.ExitCode -ne 0) { $nativeExit = $version.ExitCode }
    if ($null -ne $nativeExit -or $version.Stdout.Trim() -cne '7.8.0') {
        throw 'Prisma 7.8.0 is required.'
    }
    $operation = 'isolated listener port'
    if (Get-NetTCPConnection -LocalPort 3002 -State Listen -ErrorAction SilentlyContinue) {
        throw 'Isolated verification port 3002 is already in use.'
    }
    $operation = 'owner password prompt'
    $secret = Read-Host 'Approved sa password for the verified isolated owner' -AsSecureString
    $operation = 'owner TCP connection'
    $owner = Connect-Isolated 'sa' $secret
    $operation = 'permission baseline'
    $baseline = Get-IsolatedBaseline $owner
    $operation = 'permission probe inventory'
    $assignment = Get-Content -Raw -LiteralPath 'docs/database/ssms/access/isolated/05-assign-cutover-permissions.sql'
    $names = @([regex]::Matches($assignment,'GRANT EXECUTE ON OBJECT::(guarded\.\w+) TO \[ProductFlow_GuardedExecutor\];') |
        ForEach-Object { $_.Groups[1].Value })
    $revoked = @(foreach ($match in [regex]::Matches($assignment,'REVOKE ([A-Z, ]+) ON OBJECT::(dbo\.\w+)(?: \(([^)]+)\))? FROM \[ProductFlow_Runtime\];')) {
        $columns = @($null)
        if ($match.Groups[3].Success) { $columns = $match.Groups[3].Value -split ', ' }
        foreach ($permission in ($match.Groups[1].Value -split ', ')) {
            foreach ($column in $columns) {
                @{objectName=$match.Groups[2].Value; columnName=$column; operation=$permission}
            }
        }
    })
    if (($names | Sort-Object -Unique).Count -ne 25 -or $revoked.Count -ne 39) { throw 'Invalid permission probe inventory.' }
    $procedures = ConvertTo-Json -InputObject $names -Compress
    $withdrawals = ConvertTo-Json -InputObject $revoked -Compress
    $operation = 'business database inventory'
    $businessDatabases = Invoke-IsolatedScalar $owner ($ownerGuard + @'

IF EXISTS(SELECT 1 FROM sys.databases WHERE database_id>4 AND database_id<>DB_ID()
    AND (state_desc<>N'ONLINE' OR user_access_desc<>N'MULTI_USER'))
    THROW 51534, 'Unrelated business database isolation is unverified.', 2;
SELECT N'[' + STRING_AGG(CONVERT(nvarchar(max), N'"'+STRING_ESCAPE(name,'json')+N'"'),N',') + N']'
FROM sys.databases WHERE database_id>4 AND database_id<>DB_ID();
'@)
    if (-not $businessDatabases -or 'ProductFlow_Dev' -cnotin ($businessDatabases | ConvertFrom-Json)) {
        throw 'Primary isolation must be verified.'
    }

    $operation = 'migration file checksums'
    $migrationHashes = [ordered]@{
        '20261201000100_db001_initial' = 'bd0fc777acbb0dad53e7c868ce0e37f8241131abb0c9a812f46217044c38b1ab'
        '20261202000100_adr26_guarded_writes' = '87941fdd2201931086f771835f6837d953f05a031e5890f8d33673f61dc189f7'
        '20261203000100_db_r06_refresh_eligibility' = '284006fe0e8e6835869651f6b3cbcbc1fa7db309bde3e057d7ab859aa5cff98a'
        '20261206000100_multilingual_titles' = '773d3b203df58cd6971ad2701c666cc9f44eb741c1595c4bab1606e3d409291d'
    }
    $expectedMigrations = @(foreach ($id in $migrationHashes.Keys) {
        $hash = $migrationHashes[$id]
        if ((Get-FileHash -LiteralPath "docs/database/migrations/$id/migration.sql" -Algorithm SHA256).Hash -ine $hash) {
            throw 'Unexpected migration file checksum.'
        }
        @{name = $id; checksum = $hash}
    })
    $operation = 'isolated migration history'
    $null = Invoke-IsolatedScalar $owner ($ownerGuard + @'

IF (SELECT COUNT(*) FROM dbo._prisma_migrations)<>4 OR EXISTS (
    SELECT 1 FROM OPENJSON(@expected) WITH (name nvarchar(255), checksum nvarchar(64)) e
    WHERE NOT EXISTS (SELECT 1 FROM dbo._prisma_migrations m
        WHERE m.migration_name COLLATE Latin1_General_100_BIN2=e.name COLLATE Latin1_General_100_BIN2
          AND m.checksum COLLATE Latin1_General_100_BIN2=e.checksum COLLATE Latin1_General_100_BIN2
          AND m.finished_at IS NOT NULL AND m.rolled_back_at IS NULL)
) THROW 51534, 'Expected exactly four completed migration rows with approved hashes.', 3;
'@) @{'@expected' = (ConvertTo-Json -InputObject $expectedMigrations -Compress)}
    $operation = 'Prisma owner credential encoding'
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    $ownerPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    if (-not $ownerPassword -or $ownerPassword -match '[{}\r\n]') { throw 'Unsupported owner password format.' }
    $env:PRODUCT_FLOW_DB_EXEC_URL = "sqlserver://${CertificateHost}:${TcpPort};database=$database;schema=dbo;user=sa;password={$ownerPassword};encrypt=true;trustServerCertificate=false"
    if ($CaFile) { $env:PRODUCT_FLOW_DB_EXEC_URL += ";trustServerCertificateCA={$CaFile}" }
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $pointer = [IntPtr]::Zero
    $ownerPassword = $null
    $operation = 'Prisma migration status'
    try {
        $statusResult = Invoke-IsolatedOwnerNode '".\node_modules\prisma\build\index.js" migrate status --config "docs/database/prisma.execution.config.mjs"'
    } finally { Remove-Item Env:\PRODUCT_FLOW_DB_EXEC_URL }
    if (-not (Test-IsolatedPrismaStatus $statusResult)) {
        throw 'Prisma status did not confirm the registered isolated migrations.'
    }
    Write-Output 'PASS Prisma 7.8.0 isolated status.'

    $operation = 'temporary identity provisioning'
    $runtimePassword = New-IsolatedPassword
    $writerPassword = New-IsolatedPassword
    # Retain this run's SIDs before sending DDL, including when a committed result is lost.
    $runtimeSid = '0x' + [Guid]::NewGuid().ToString('N')
    $writerSid = '0x' + [Guid]::NewGuid().ToString('N')
    $provisionAttempted = $true
    $null = Invoke-IsolatedScalar $owner ($ownerGuard + @'

SET XACT_ABORT ON;
IF SUSER_ID(N'ProductFlow_ML001_Runtime') IS NOT NULL OR SUSER_ID(N'ProductFlow_ML001_GuardedWriter') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID(N'ProductFlow_ML001_Runtime') IS NOT NULL
   OR DATABASE_PRINCIPAL_ID(N'ProductFlow_ML001_GuardedWriter') IS NOT NULL
    THROW 51534, 'Temporary identity already exists. Review the earlier isolated run first.', 4;
IF (SELECT COUNT(*) FROM sys.database_permissions
    WHERE class=0 AND type=N'CO' AND state=N'D' AND grantor_principal_id=DATABASE_PRINCIPAL_ID(N'dbo')
      AND grantee_principal_id IN(DATABASE_PRINCIPAL_ID(N'ProductFlow_App'),DATABASE_PRINCIPAL_ID(N'ProductFlow_GuardedWriter')))<>2
    THROW 51534, 'Original isolated CONNECT denials were not found.', 5;
BEGIN TRANSACTION;
DECLARE @ddl nvarchar(max)=N'CREATE LOGIN [ProductFlow_ML001_Runtime] WITH PASSWORD='
    +QUOTENAME(@runtimePassword,'''')
    +N',SID='+CONVERT(nvarchar(34),CONVERT(binary(16),@runtimeSid,1),1)
    +N',DEFAULT_DATABASE=[ProductFlow_Dev_ADR26_Isolated],CHECK_POLICY=ON,CHECK_EXPIRATION=OFF;'
    +N'CREATE LOGIN [ProductFlow_ML001_GuardedWriter] WITH PASSWORD='
    +QUOTENAME(@writerPassword,'''')
    +N',SID='+CONVERT(nvarchar(34),CONVERT(binary(16),@writerSid,1),1)
    +N',DEFAULT_DATABASE=[ProductFlow_Dev_ADR26_Isolated],CHECK_POLICY=ON,CHECK_EXPIRATION=OFF;';
EXEC sys.sp_executesql @ddl;
CREATE USER [ProductFlow_ML001_Runtime] FOR LOGIN [ProductFlow_ML001_Runtime];
CREATE USER [ProductFlow_ML001_GuardedWriter] FOR LOGIN [ProductFlow_ML001_GuardedWriter];
ALTER ROLE [ProductFlow_Runtime] ADD MEMBER [ProductFlow_ML001_Runtime];
ALTER ROLE [ProductFlow_GuardedExecutor] ADD MEMBER [ProductFlow_ML001_GuardedWriter];
COMMIT TRANSACTION;
'@) @{'@runtimePassword'=$runtimePassword; '@writerPassword'=$writerPassword; '@runtimeSid'=$runtimeSid; '@writerSid'=$writerSid}
    $operation = 'restricted runtime verification'
    Test-IsolatedApplicationLogin $runtime $runtimePassword $false
    $operation = 'restricted writer verification'
    Test-IsolatedApplicationLogin $writer $writerPassword $true

    $operation = 'isolated application configuration'
    $env:PRODUCT_FLOW_DB_TARGET = $database
    $env:PRODUCT_FLOW_PERSISTENCE = 'sqlserver'
    $env:NODE_ENV = 'development'
    if ($CaFile) { $env:PRODUCT_FLOW_DB_CA_FILE = $CaFile }
    $env:PRODUCT_FLOW_ML001_ISOLATED_ACCESS = '1'
    $env:PRODUCT_FLOW_PLAYWRIGHT_DEV = '1'
    $escapedRuntime = [uri]::EscapeDataString($runtimePassword)
    $escapedWriter = [uri]::EscapeDataString($writerPassword)
    $env:PRODUCT_FLOW_DB_RUNTIME_URL = "sqlserver://${runtime}:${escapedRuntime}@${CertificateHost}:${TcpPort}/$database"
    $env:PRODUCT_FLOW_DB_GUARDED_WRITER_URL = "sqlserver://${writer}:${escapedWriter}@${CertificateHost}:${TcpPort}/$database"
    $env:PRODUCT_FLOW_MULTILINGUAL_TITLES = '1'
    $env:PRODUCT_FLOW_MULTILINGUAL_ROLE_WRITES = '1'
    $operation = 'owner guarded deployment checkpoint'
    Write-Output 'Run the documented SSMS guarded deployment. Leave this PowerShell window open.'
    if ((Read-Host 'After ML-EXEC-02 SSMS deployment and metadata verification, type DEPLOYED') -cne 'DEPLOYED') {
        throw 'Stopped before interactive acceptance.'
    }
    $operation = 'live guarded acceptance'
    $probe = Invoke-IsolatedOwnerNode 'node_modules/vitest/vitest.mjs run --config vitest.sql-server.config.mts -t "verifies ML-EXEC-02 role compatibility and atomic title audit"'
    if ($probe.ExitCode -ne 0) { $nativeExit = $probe.ExitCode; throw 'Guarded acceptance did not pass.' }
    Write-Output 'PASS isolated guarded acceptance probe.'
    $operation = 'isolated application launch'
    $application = Start-Process -FilePath (Get-Command node).Source -ArgumentList @('scripts/dev.cjs','--port','3002') -WindowStyle Hidden -PassThru
    Write-Output 'Run the documented ML-EXEC-03 owner population, then verify the isolated app at http://127.0.0.1:3002.'
    $operation = 'isolated application acceptance'
    if ((Read-Host 'After the guarded probes, atomic population and final application acceptance, type VERIFIED') -cne 'VERIFIED') {
        throw 'Isolated application acceptance was not confirmed.'
    }
    $operation = 'committed population audit'
    $null = Invoke-IsolatedScalar $owner ($ownerGuard + @'

IF (SELECT COUNT(*) FROM dbo.authorization_audit a
    CROSS APPLY OPENJSON(CASE WHEN ISJSON(a.safe_delta)=1 THEN a.safe_delta END)
      WITH (executionLogin sysname, targetDatabase sysname, mappingSha256 nvarchar(64), affectedRows int, titleValues int) evidence
    WHERE action_code=N'database.multilingualTitlePopulation' AND outcome=N'applied'
      AND evidence.executionLogin=N'sa' AND evidence.targetDatabase=N'ProductFlow_Dev_ADR26_Isolated'
      AND evidence.mappingSha256=N'ae4d21e99b5d40dd315bc7cc68e0a8a4256040534855aca74d4bfdb8c3204f0b'
      AND evidence.affectedRows=132 AND evidence.titleValues=264)<>1
    THROW 51534, 'Expected one committed owner audit for the 132 rows and 264 title values.', 10;
'@)
    Write-Output 'Owner confirmed isolated acceptance. The access window will now close.'
} catch {
    $failureMessage = Format-IsolatedOwnerFailure $operation $_ $nativeExit $statusResult
} finally {
    try {
        $operation = 'isolated application shutdown'
        if ($application -and -not $application.HasExited) { $null = & taskkill.exe /PID $application.Id /T /F }
        if ($provisionAttempted) {
            $operation = 'temporary identity cleanup'
            if ($owner.State -ne [System.Data.ConnectionState]::Open) {
                $owner.Dispose()
                $owner = Connect-Isolated 'sa' $secret
            }
            $cleaned = Invoke-IsolatedScalar $owner ($ownerGuard + @'

DECLARE @runtime binary(16)=CONVERT(binary(16),@runtimeSid,1),
        @writer binary(16)=CONVERT(binary(16),@writerSid,1);
DECLARE @ownsRuntime bit=CASE WHEN SUSER_SID(N'ProductFlow_ML001_Runtime')=@runtime THEN 1 ELSE 0 END,
        @ownsWriter bit=CASE WHEN SUSER_SID(N'ProductFlow_ML001_GuardedWriter')=@writer THEN 1 ELSE 0 END;
IF @ownsRuntime=0 AND @ownsWriter=0 BEGIN SELECT 0; RETURN; END;
USE [master];
IF @ownsRuntime=1 ALTER LOGIN [ProductFlow_ML001_Runtime] DISABLE;
IF @ownsWriter=1 ALTER LOGIN [ProductFlow_ML001_GuardedWriter] DISABLE;
IF (SELECT COUNT(*) FROM sys.sql_logins WHERE is_disabled=1 AND sid IN(@runtime,@writer))
    <> CONVERT(int,@ownsRuntime)+CONVERT(int,@ownsWriter)
    THROW 51534, 'Temporary identity shutdown failed.', 11;
IF EXISTS (SELECT 1 FROM sys.dm_exec_sessions
    WHERE security_id IN(@runtime,@writer) OR original_security_id IN(@runtime,@writer))
    THROW 51534, 'Close the remaining isolated application sessions and finish cleanup.', 12;
USE [ProductFlow_Dev_ADR26_Isolated];
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS(SELECT 1 FROM sys.database_principals WHERE
        (name=N'ProductFlow_ML001_Runtime' AND @ownsRuntime=1 AND sid<>@runtime)
     OR (name=N'ProductFlow_ML001_GuardedWriter' AND @ownsWriter=1 AND sid<>@writer))
    THROW 51534, 'Unexpected temporary database user SID.', 13;
IF @ownsRuntime=1 AND DATABASE_PRINCIPAL_ID(N'ProductFlow_ML001_Runtime') IS NOT NULL
    DROP USER [ProductFlow_ML001_Runtime];
IF @ownsWriter=1 AND DATABASE_PRINCIPAL_ID(N'ProductFlow_ML001_GuardedWriter') IS NOT NULL
    DROP USER [ProductFlow_ML001_GuardedWriter];
COMMIT TRANSACTION;
SELECT 1;
'@) @{'@runtimeSid'=$runtimeSid; '@writerSid'=$writerSid}
            $operation = 'restored permission baseline'
            if ((Get-IsolatedBaseline $owner) -cne $baseline) {
                throw 'Restored permission and membership inventories differ from the captured baseline.'
            }
            if ($cleaned -eq 1) {
                Write-Output 'PASS temporary logins for this run disabled and the original isolated permission baseline restored.'
            }
        }
    } catch {
        $cleanupMessage = Format-IsolatedOwnerFailure $operation $_
        $failureMessage = (@($failureMessage, $cleanupMessage) | Where-Object { $_ }) -join ' '
    } finally {
        foreach ($name in $environment) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
        if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
        if ($owner) { $owner.Dispose() }
        if ($secret) { $secret.Dispose() }
        $ownerPassword = $runtimePassword = $writerPassword = $escapedRuntime = $escapedWriter = $null
        if ($locationPushed) { Pop-Location }
    }
}
if ($failureMessage) { throw $failureMessage }
