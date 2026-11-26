<#
.SYNOPSIS
  Applies db/migrations.sql (idempotent: safe to run again) to a SQL Server database.

.EXAMPLE
  # Windows authentication, create the database if missing
  powershell -ExecutionPolicy Bypass -File db\apply-migrations.ps1 -Server localhost -Database BankingDb -CreateDatabase

.EXAMPLE
  # Any connection string (e.g. SQL login); the password is not stored anywhere
  powershell -ExecutionPolicy Bypass -File db\apply-migrations.ps1 -ConnectionString "Server=db01;Database=BankingDb;User Id=deployer;Password=...;TrustServerCertificate=True"

.NOTES
  Windows PowerShell 5.1 compatible. Regenerate the script after adding a migration:
    dotnet ef migrations script --idempotent -p api/Banking.Infrastructure -s api/Banking.Api -o db/migrations.sql
#>
param(
    [string]$Server = 'localhost',
    [string]$Database = 'BankingDb',
    [string]$ConnectionString,
    [switch]$CreateDatabase
)

$ErrorActionPreference = 'Stop'
$scriptPath = Join-Path $PSScriptRoot 'migrations.sql'
if (-not (Test-Path $scriptPath)) { throw "Not found: $scriptPath" }

if (-not $ConnectionString) {
    $ConnectionString = "Server=$Server;Database=$Database;Integrated Security=True;TrustServerCertificate=True;"
}
$builder = New-Object System.Data.SqlClient.SqlConnectionStringBuilder $ConnectionString
# PSBase: PowerShell treats the builder as a dictionary, so plain .Property would be read as a key.
$dbName = $builder.PSBase.InitialCatalog
if (-not $dbName) { throw 'The connection string must name a database.' }
if ($dbName -notmatch '^[A-Za-z0-9_]+$') { throw "Unsupported database name: $dbName" }

function Invoke-Sql([string]$connStr, [string]$sql) {
    $conn = New-Object System.Data.SqlClient.SqlConnection $connStr
    try {
        $conn.Open()
        $cmd = $conn.CreateCommand()
        $cmd.CommandTimeout = 300
        $cmd.CommandText = $sql
        [void]$cmd.ExecuteNonQuery()
    } finally { $conn.Dispose() }
}

if ($CreateDatabase) {
    $master = New-Object System.Data.SqlClient.SqlConnectionStringBuilder $ConnectionString
    $master.PSBase.InitialCatalog = 'master'
    Invoke-Sql $master.PSBase.ConnectionString "IF DB_ID(N'$dbName') IS NULL CREATE DATABASE [$dbName];"
    Write-Host "Database ready: $dbName"
}

# Split on GO batch separators (lines containing only GO).
$text = [System.IO.File]::ReadAllText($scriptPath)
$batches = [regex]::Split($text, '(?im)^\s*GO\s*$') | Where-Object { $_.Trim().Length -gt 0 }

$i = 0
foreach ($batch in $batches) {
    $i++
    Invoke-Sql $ConnectionString $batch
}
Write-Host "Applied $i batches from migrations.sql to $dbName."
