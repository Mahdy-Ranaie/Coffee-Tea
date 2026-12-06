const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const test = require("node:test");

const wrapperPath = resolve(__dirname, "open-ml001-isolated-access.ps1");

test("tracks provisioning before the SQL call and limits interrupted cleanup to this run's SIDs", () => {
  const wrapper = readFileSync(wrapperPath, "utf8");
  const provisioning = wrapper.slice(
    wrapper.lastIndexOf("$operation = 'temporary identity provisioning'"),
  );
  assert.match(
    provisioning,
    /\$runtimeSid = .*\r?\n.*\$writerSid = .*\r?\n\s*\$provisionAttempted = \$true\r?\n\s*\$null = Invoke-IsolatedScalar/,
  );
  assert.match(
    provisioning,
    /BEGIN TRANSACTION;[\s\S]*CREATE LOGIN[\s\S]*ALTER ROLE[\s\S]*COMMIT TRANSACTION;/,
  );
  assert.match(wrapper, /if \(\$provisionAttempted\) \{[\s\S]*Connect-Isolated 'sa' \$secret/);
  assert.match(wrapper, /SUSER_SID\(N'ProductFlow_ML001_Runtime'\)=@runtime/);
  assert.match(wrapper, /SUSER_SID\(N'ProductFlow_ML001_GuardedWriter'\)=@writer/);
  assert.match(
    wrapper,
    /IF @ownsRuntime=0 AND @ownsWriter=0 BEGIN SELECT 0; RETURN; END;[\s\S]*IF @ownsRuntime=1 ALTER LOGIN/,
  );
});

test("skips removed user mappings and keeps login retirement separate from automatic cleanup", () => {
  const wrapper = readFileSync(wrapperPath, "utf8");
  assert.doesNotMatch(wrapper, /DROP LOGIN|ALTER LOGIN[^\r\n]*\bENABLE\b/i);
  assert.match(
    wrapper,
    /IF @ownsRuntime=1 AND DATABASE_PRINCIPAL_ID\(N'ProductFlow_ML001_Runtime'\) IS NOT NULL\s+DROP USER/,
  );
  assert.match(
    wrapper,
    /IF @ownsWriter=1 AND DATABASE_PRINCIPAL_ID\(N'ProductFlow_ML001_GuardedWriter'\) IS NOT NULL\s+DROP USER/,
  );
  assert.match(wrapper, /\(Get-IsolatedBaseline \$owner\) -cne \$baseline/);
  const manual = readFileSync(
    resolve(__dirname, "../docs/database/ssms/multilingual/03-retire-disabled-ml001-logins.sql"),
    "utf8",
  );
  assert.match(manual, /p\.is_disabled<>1\s+OR p\.sid<>l\.sid OR p\.create_date<>l\.create_date/);
  assert.match(
    manual,
    /N'ProductFlow_ML001_Runtime',0xDD87E144D76E414A963667E7BED522E9,CONVERT\(datetime,'2026-12-06T06:32:56\.040',126\)/,
  );
  assert.match(
    manual,
    /N'ProductFlow_ML001_GuardedWriter',0xA82F69AD1E4144ED83E647C9638399F9,CONVERT\(datetime,'2026-12-06T06:32:56\.043',126\)/,
  );
  assert.match(
    manual,
    /EXEC sys\.sp_executesql @checks[\s\S]*IF SUSER_ID\(N'ProductFlow_ML001_Runtime'\) IS NOT NULL DROP LOGIN/,
  );
  assert.equal((manual.match(/DROP LOGIN \[ProductFlow_ML001_\w+\];/g) ?? []).length, 2);
  assert.match(
    wrapper,
    /SUSER_ID\(N'ProductFlow_ML001_Runtime'\) IS NOT NULL OR SUSER_ID\(N'ProductFlow_ML001_GuardedWriter'\) IS NOT NULL[\s\S]*THROW 51534, 'Temporary identity already exists/,
  );
});

const checks = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$tokens = $null
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($env:ML001_TEST_SCRIPT, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw 'The owner wrapper failed PowerShell syntax validation.' }

# Exercise only the pure helpers. Never run the owner workflow or open a connection.
foreach ($name in 'New-IsolatedOwnerConnectionString', 'Get-IsolatedSqlFailureReason', 'Format-IsolatedOwnerFailure',
    'Invoke-IsolatedOwnerNode', 'Test-IsolatedPrismaStatus', 'Format-IsolatedPrismaFailure') {
    $definition = $ast.Find({
        param($node)
        $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name
    }, $true)
    if (-not $definition) { throw "Missing helper: $name" }
    . ([scriptblock]::Create($definition.Extent.Text))
}

$connectionString = New-IsolatedOwnerConnectionString 'c23018' 49605 'ProductFlow_Dev_ADR26_Isolated'
$builder = [System.Data.SqlClient.SqlConnectionStringBuilder]::new($connectionString)
if ($builder['Data Source'] -cne 'tcp:c23018,49605' -or
    $builder['Initial Catalog'] -cne 'ProductFlow_Dev_ADR26_Isolated' -or
    -not $builder['Encrypt'] -or $builder['TrustServerCertificate'] -or
    $builder['Pooling'] -or $builder['Connect Timeout'] -ne 8 -or
    $builder['User ID'] -or $builder['Password'] -or $builder['Integrated Security']) {
    throw 'The connection builder did not preserve the approved endpoint or TLS settings.'
}
Write-Output 'PASS Windows PowerShell connection construction and TLS settings.'

$sentinel = 'synthetic secret and sqlserver://synthetic:secret@example.invalid'
$tlsError = [System.Security.Authentication.AuthenticationException]::new($sentinel)
$wrapped = [System.InvalidOperationException]::new($sentinel, $tlsError)
$record = [System.Management.Automation.ErrorRecord]::new($wrapped, $sentinel, 'SecurityError', $sentinel)
$report = Format-IsolatedOwnerFailure 'owner TCP connection' $record
if ($report -notmatch 'owner TCP connection \[TLS-AUTHENTICATION\]' -or
    $report -notmatch 'trusted certificate chain' -or $report -match 'synthetic|sqlserver://') {
    throw 'The TLS diagnostic was ambiguous or exposed provider text.'
}
$generic = [System.Management.Automation.ErrorRecord]::new(
    [System.InvalidOperationException]::new($sentinel), $sentinel, 'InvalidOperation', $sentinel
)
$report = Format-IsolatedOwnerFailure 'Prisma version' $generic 7
if ($report -notmatch 'Prisma version \[EXIT-7\]' -or $report -notmatch '7\.8\.0' -or
    $report -match 'synthetic|sqlserver://') {
    throw 'The version diagnostic was ambiguous or exposed provider text.'
}
$report = Format-IsolatedOwnerFailure 'public CA file' $generic
if ($report -notmatch 'public CA file \[GATE\]' -or $report -notmatch 'certificate file is missing' -or
    $report -match 'synthetic|sqlserver://') {
    throw 'The preflight gate diagnostic was ambiguous or exposed provider text.'
}
Write-Output 'PASS nested TLS, native-exit, and local-gate diagnostics redact exception strings.'

if ((Get-IsolatedSqlFailureReason 18456 8 'fallback') -notmatch 'rejected authentication' -or
    (Get-IsolatedSqlFailureReason 51533 2 'fallback') -notmatch 'direct sysadmin' -or
    (Get-IsolatedSqlFailureReason 51534 2 'fallback') -notmatch 'isolation is unverified' -or
    (Get-IsolatedSqlFailureReason 51534 3 'fallback') -notmatch 'migration rows' -or
    (Get-IsolatedSqlFailureReason 245 1 'safe fallback') -cne 'safe fallback') {
    throw 'SQL diagnostics did not preserve the distinct target, owner and isolation gate reasons.'
}
Write-Output 'PASS SQL authentication, owner, isolation and history reasons.'

$ok = Invoke-IsolatedOwnerNode '-e "console.error(''Loaded Prisma config from mock.config.mjs.''); console.log(''Database schema is up to date!'')"'
if (-not (Test-IsolatedPrismaStatus $ok) -or $ok.Stderr -notmatch 'Loaded Prisma config') {
    throw 'A normal stderr notice must not prevent successful status validation.'
}
$missing = Invoke-IsolatedOwnerNode '-e "console.log(''Database schema is up to date! (unverified)'')"'
if ((Test-IsolatedPrismaStatus $missing) -or
    (Format-IsolatedPrismaFailure $missing) -notmatch 'EXIT-0/STATUS-UNCONFIRMED') {
    throw 'A zero exit without exact confirmation must remain distinguishable.'
}
$failed = Invoke-IsolatedOwnerNode '-e "console.error(''Error: P1011: sqlserver://synthetic:secret@example.invalid''); process.exitCode=1"'
$report = Format-IsolatedOwnerFailure 'Prisma migration status' $generic $null $failed
if ((Test-IsolatedPrismaStatus $failed) -or $report -notmatch 'EXIT-1/P1011' -or
    $report -notmatch 'certificate validation failed' -or $report -match 'synthetic|sqlserver://') {
    throw 'A nonzero Prisma TLS failure must retain only its safe code and explanation.'
}

$root = Split-Path -Parent (Split-Path -Parent $env:ML001_TEST_SCRIPT)
Push-Location -LiteralPath $root
try {
    $env:PRODUCT_FLOW_DB_EXEC_URL = 'sqlserver://offline.invalid;database=ProductFlow_Dev_ADR26_Isolated'
    $help = Invoke-IsolatedOwnerNode '".\node_modules\prisma\build\index.js" migrate status --help --config "docs/database/prisma.execution.config.mjs"'
    if ($help.ExitCode -ne 0 -or $help.Stderr -notmatch 'Loaded Prisma config' -or
        $help.Stdout -notmatch 'migrate status') { throw 'Pinned local Prisma status help failed.' }
} finally {
    Remove-Item Env:\PRODUCT_FLOW_DB_EXEC_URL -ErrorAction SilentlyContinue
    Pop-Location
}
Write-Output 'PASS direct Node invocation, private streams and distinct Prisma status failures.'
exit
`;

test(
  "builds the verified owner endpoint and sanitizes preflight errors offline",
  {
    skip: process.platform !== "win32",
  },
  () => {
    const command = Buffer.from(checks, "utf16le").toString("base64");
    const result = spawnSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", command],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          ML001_TEST_SCRIPT: wrapperPath,
        },
      },
    );
    assert.ifError(result.error);
    const diagnostics = result.stderr.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").trim();
    assert.equal(result.status, 0, diagnostics);
    assert.equal(diagnostics, "");
    assert.equal((result.stdout.match(/PASS /g) ?? []).length, 4);
  },
);
