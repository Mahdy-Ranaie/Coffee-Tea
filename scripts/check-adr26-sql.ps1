param(
    [Parameter(Mandatory = $true)]
    [string] $ScriptDomPath
)

# Parse SQL Server 2022 batches locally. SQLCMD directives are checked separately.
$ErrorActionPreference = 'Stop'
Add-Type -LiteralPath $ScriptDomPath
$parser = [Microsoft.SqlServer.TransactSql.ScriptDom.TSql160Parser]::new($true)
$database = Join-Path $PSScriptRoot '../docs/database'
$migration = Get-Item -LiteralPath (Join-Path $database 'migrations/20261202000100_adr26_guarded_writes/migration.sql')
$scripts = Get-ChildItem -LiteralPath (Join-Path $database 'ssms/guarded') -Filter '*.sql'
$failures = [System.Collections.Generic.List[string]]::new()

foreach ($file in @($migration) + @($scripts)) {
    $sql = [IO.File]::ReadAllText($file.FullName)
    if ($file.Name -eq '01-deploy-isolated.sql') {
        $directives = [regex]::Matches($sql, '(?m)^:[^\r\n]+').Value
        $expected = ':ON ERROR EXIT', ':r docs/database/migrations/20261202000100_adr26_guarded_writes/migration.sql'
        if (($directives -join ';') -cne ($expected -join ';')) {
            $failures.Add('The isolated SQLCMD driver directives differ from the approved migration path.')
        }
        $sql = $sql -replace '(?m)^:[^\r\n]+', ''
    }

    $reader = [IO.StringReader]::new($sql)
    $errors = $null
    try { $batch = $parser.Parse($reader, [ref] $errors) }
    finally { $reader.Dispose() }
    foreach ($errorItem in $errors) {
        $failures.Add(('{0} line {1}, column {2} {3}' -f $file.Name, $errorItem.Line, $errorItem.Column, $errorItem.Message))
    }
    if ($errors.Count -eq 0) { Write-Output ('Parsed {0} ({1} batches)' -f $file.Name, $batch.Batches.Count) }
}

if ($failures.Count -gt 0) { throw ($failures -join [Environment]::NewLine) }
