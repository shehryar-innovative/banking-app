# Shared helpers for smoke-*.ps1. Dot-source after defining $BaseUrl.
# Windows PowerShell 5.1 (.NET Framework) compatible: no .NET Core-only APIs, ASCII only.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$script:http = [System.Net.Http.HttpClient]::new()
$script:results = @()

function New-ApiRequest([string]$Method, [string]$Path, $Body = $null, [string]$Token = $null) {
    $req = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new($Method), "$BaseUrl$Path")
    if ($Token) { $req.Headers.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $Token) }
    if ($null -ne $Body) { $req.Content = [System.Net.Http.StringContent]::new(($Body | ConvertTo-Json -Depth 5), [Text.Encoding]::UTF8, 'application/json') }
    $req
}

function ConvertTo-ApiResult($Response) {
    $text = $Response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    [pscustomobject]@{ Status = [int]$Response.StatusCode; Json = $(if ($text) { try { $text | ConvertFrom-Json } catch { $text } }) }
}

function Call([string]$Method, [string]$Path, $Body = $null, [string]$Token = $null) {
    ConvertTo-ApiResult ($script:http.SendAsync((New-ApiRequest $Method $Path $Body $Token)).GetAwaiter().GetResult())
}

# Sends the same request N times at once; returns all results.
function Invoke-Parallel([int]$Count, [string]$Method, [string]$Path, $Body, [string]$Token) {
    $tasks = @(1..$Count | ForEach-Object { $script:http.SendAsync((New-ApiRequest $Method $Path $Body $Token)) })
    [System.Threading.Tasks.Task]::WaitAll([System.Threading.Tasks.Task[]]$tasks)
    $tasks | ForEach-Object { ConvertTo-ApiResult $_.Result }
}

function Check([string]$Name, $Response, [int]$Expected, [scriptblock]$Extra = $null) {
    $ok = $Response.Status -eq $Expected
    if ($ok -and $Extra) { $ok = [bool](& $Extra $Response.Json) }
    $script:results += [pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $Name; Expected = $Expected; Got = $Response.Status
        Detail = $(if (-not $ok -and $Response.Json.title) { $Response.Json.title } else { '' }) }
}

# Records a check that is not a single HTTP call.
function Assert([string]$Name, [bool]$Condition, [string]$Detail = '') {
    $script:results += [pscustomobject]@{ Result = $(if ($Condition) { 'PASS' } else { 'FAIL' }); Test = $Name; Expected = '-'; Got = '-'
        Detail = $(if (-not $Condition) { $Detail } else { '' }) }
}

# No static RandomNumberGenerator.GetBytes on .NET Framework, so fill a buffer via Create().
function NewPassword {
    $b = New-Object byte[] 12
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($b) } finally { $rng.Dispose() }
    'Pw1' + ([Convert]::ToBase64String($b) -replace '[^A-Za-z0-9]', 'x')
}

# Prompts for admin credentials (hidden) and returns the login JSON (token + user). Exits on failure.
function Connect-Admin {
    $email = Read-Host 'Admin email'
    $sec = Read-Host 'Admin password' -AsSecureString
    $r = Call POST '/api/auth/login' @{ email = $email; password = [Net.NetworkCredential]::new('', $sec).Password }
    Check 'Admin login' $r 200 { param($j) $j.user.role -eq 'Admin' }
    if ($r.Status -ne 200) { Write-Results; exit 1 }
    $r.Json
}

function Write-Results {
    $script:results | Format-Table -AutoSize
    $fail = @($script:results | Where-Object Result -eq 'FAIL').Count
    "{0} passed, {1} failed" -f ($script:results.Count - $fail), $fail
}
