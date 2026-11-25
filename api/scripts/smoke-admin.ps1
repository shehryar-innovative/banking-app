<#
  Smoke test for Admin features + role enforcement. Run against a local API (default http://localhost:5276).
  Prompts for the admin email/password; creates a test bank, bank staff and customer (random passwords, never printed).
  Usage:  powershell -ExecutionPolicy Bypass -File api\scripts\smoke-admin.ps1 [-BaseUrl http://localhost:5276]
  Compatible with Windows PowerShell 5.1 (.NET Framework); do not use .NET Core-only APIs here.
#>
param([string]$BaseUrl = 'http://localhost:5276')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$http = [System.Net.Http.HttpClient]::new()
$script:results = @()

function Call([string]$Method, [string]$Path, $Body = $null, [string]$Token = $null) {
    $req = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::new($Method), "$BaseUrl$Path")
    if ($Token) { $req.Headers.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $Token) }
    if ($null -ne $Body) { $req.Content = [System.Net.Http.StringContent]::new(($Body | ConvertTo-Json -Depth 5), [Text.Encoding]::UTF8, 'application/json') }
    $res = $http.SendAsync($req).GetAwaiter().GetResult()
    $text = $res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    [pscustomobject]@{ Status = [int]$res.StatusCode; Json = $(if ($text) { try { $text | ConvertFrom-Json } catch { $text } }) }
}

function Check([string]$Name, $Response, [int]$Expected, [scriptblock]$Extra = $null) {
    $ok = $Response.Status -eq $Expected
    if ($ok -and $Extra) { $ok = [bool](& $Extra $Response.Json) }
    $script:results += [pscustomobject]@{ Result = $(if ($ok) { 'PASS' } else { 'FAIL' }); Test = $Name; Expected = $Expected; Got = $Response.Status
        Detail = $(if (-not $ok -and $Response.Json.title) { $Response.Json.title } else { '' }) }
}

# Windows PowerShell 5.1 / .NET Framework: no static RandomNumberGenerator.GetBytes, so fill a buffer via Create().
function NewPassword {
    $b = New-Object byte[] 12
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($b) } finally { $rng.Dispose() }
    'Pw1' + ([Convert]::ToBase64String($b) -replace '[^A-Za-z0-9]', 'x')
}

# --- admin login ---
$adminEmail = Read-Host 'Admin email'
$sec = Read-Host 'Admin password' -AsSecureString
$r = Call POST '/api/auth/login' @{ email = $adminEmail; password = [Net.NetworkCredential]::new('', $sec).Password }
Check 'Admin login' $r 200 { param($j) $j.user.role -eq 'Admin' }
if ($r.Status -ne 200) { $script:results | Format-Table -AutoSize; exit 1 }
$admin = $r.Json.token; $adminId = $r.Json.user.id

Check 'Admin endpoint without token -> 401' (Call GET '/api/admin/overview') 401
Check 'Overview' (Call GET '/api/admin/overview' -Token $admin) 200

# --- banks ---
$code = 'T' + (Get-Random -Minimum 10000 -Maximum 99999)
$r = Call POST '/api/admin/banks' @{ name = "Smoke Bank $code"; code = $code } $admin
Check 'Create bank' $r 201 { param($j) $j.code -eq $code -and $j.isActive }
$bankId = $r.Json.id
Check 'Duplicate bank code -> 409' (Call POST '/api/admin/banks' @{ name = 'Dup'; code = $code } $admin) 409
Check 'Invalid bank code -> 400' (Call POST '/api/admin/banks' @{ name = 'Bad'; code = '!!' } $admin) 400
Check 'Get missing bank -> 404 + correlationId' (Call GET '/api/admin/banks/99999999' -Token $admin) 404 { param($j) $j.correlationId }
Check 'List banks' (Call GET '/api/admin/banks' -Token $admin) 200 { param($j) @($j | Where-Object id -eq $bankId).Count -eq 1 }

# --- users ---
$staffEmail = "staff.$code@test.local".ToLower(); $staffPw = NewPassword
$r = Call POST '/api/admin/users' @{ fullName = 'Smoke Staff'; email = $staffEmail; password = $staffPw; role = 'Bank'; bankId = $bankId } $admin
Check 'Create bank staff' $r 201 { param($j) $j.role -eq 'Bank' -and $j.bankId -eq $bankId -and $j.accounts.Count -eq 0 }

$custEmail = "customer.$code@test.local".ToLower(); $custPw = NewPassword
$r = Call POST '/api/admin/users' @{ fullName = 'Smoke Customer'; email = $custEmail; password = $custPw; role = 'User'; bankId = $bankId; initialDeposit = 1000.50 } $admin
Check 'Create customer + account + opening deposit' $r 201 { param($j) $j.accounts.Count -eq 1 -and $j.accounts[0].balance -eq 1000.50 -and $j.accounts[0].accountNumber.Length -eq 12 }
$custId = $r.Json.id

Check 'Duplicate email -> 409' (Call POST '/api/admin/users' @{ fullName = 'Dup'; email = $custEmail; password = $custPw; role = 'User'; bankId = $bankId } $admin) 409
Check 'Customer without bank -> 400' (Call POST '/api/admin/users' @{ fullName = 'No Bank'; email = "nobank.$code@test.local"; password = $custPw; role = 'User' } $admin) 400
Check 'Weak password -> 400' (Call POST '/api/admin/users' @{ fullName = 'Weak'; email = "weak.$code@test.local"; password = 'password'; role = 'User'; bankId = $bankId } $admin) 400
Check 'Deposit with 3 decimals -> 400' (Call POST '/api/admin/users' @{ fullName = 'Dec'; email = "dec.$code@test.local"; password = $custPw; role = 'User'; bankId = $bankId; initialDeposit = 1.234 } $admin) 400
Check 'Search users' (Call GET "/api/admin/users?search=$custEmail" -Token $admin) 200 { param($j) $j.total -eq 1 }

# --- role enforcement ---
$cust = (Call POST '/api/auth/login' @{ email = $custEmail; password = $custPw }).Json.token
$staff = (Call POST '/api/auth/login' @{ email = $staffEmail; password = $staffPw }).Json.token
Check 'Customer -> admin endpoint 403' (Call GET '/api/admin/overview' -Token $cust) 403
Check 'Bank staff -> admin endpoint 403' (Call GET '/api/admin/users' -Token $staff) 403
Check 'Bank staff token has bank' (Call GET '/api/auth/me' -Token $staff) 200 { param($j) $j.bankId -eq $bankId }

# --- deactivation takes effect immediately ---
Check 'Admin cannot deactivate self -> 400' (Call PUT "/api/admin/users/$adminId" @{ fullName = 'Self Deactivate Test'; isActive = $false } $admin) 400
Check 'Deactivate customer' (Call PUT "/api/admin/users/$custId" @{ fullName = 'Smoke Customer'; isActive = $false } $admin) 200 { param($j) -not $j.isActive }
Check 'Deactivated customer old token -> 401' (Call GET '/api/auth/me' -Token $cust) 401
Check 'Deactivated customer login -> 401' (Call POST '/api/auth/login' @{ email = $custEmail; password = $custPw }) 401
Check 'Reactivate customer' (Call PUT "/api/admin/users/$custId" @{ fullName = 'Smoke Customer'; isActive = $true } $admin) 200

Check 'Deactivate bank' (Call PUT "/api/admin/banks/$bankId" @{ name = "Smoke Bank $code"; isActive = $false } $admin) 200
Check 'Staff of inactive bank -> 401' (Call GET '/api/auth/me' -Token $staff) 401
Check 'Reactivate bank' (Call PUT "/api/admin/banks/$bankId" @{ name = "Smoke Bank $code"; isActive = $true } $admin) 200

Check 'Reset password' (Call POST "/api/admin/users/$custId/reset-password" @{ newPassword = (NewPassword) } $admin) 204
Check 'Old password rejected after reset' (Call POST '/api/auth/login' @{ email = $custEmail; password = $custPw }) 401

# --- activity ---
Check 'Audit log: UserCreated entries' (Call GET '/api/admin/audit-logs?action=UserCreated&pageSize=5' -Token $admin) 200 { param($j) $j.total -ge 2 -and $j.items[0].correlationId }

$script:results | Format-Table -AutoSize
$fail = @($script:results | Where-Object Result -eq 'FAIL').Count
"{0} passed, {1} failed" -f ($script:results.Count - $fail), $fail
