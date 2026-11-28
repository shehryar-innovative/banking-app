<#
  Smoke test for Bank staff features: summary, transaction logs, cash-in/cash-out reports, bank data isolation.
  Prompts for the admin email/password (used only to create two test banks with staff and customers).
  Usage:  powershell -ExecutionPolicy Bypass -File api\scripts\smoke-bank.ps1 [-BaseUrl http://localhost:5276]
  Compatible with Windows PowerShell 5.1 (.NET Framework); do not use .NET Core-only APIs here.
#>
param([string]$BaseUrl = 'http://localhost:5276')
. (Join-Path $PSScriptRoot '_smoke-common.ps1')

$admin = (Connect-Admin).token
$suffix = Get-Random -Minimum 10000 -Maximum 99999

function New-TestUser([string]$Name, [string]$Role, [int]$BankId, $Deposit = $null) {
    $email = ("{0}.{1}@test.local" -f ($Name -replace ' ', '.'), $suffix).ToLower()
    $pw = NewPassword
    $body = @{ fullName = $Name; email = $email; password = $pw; role = $Role; bankId = $BankId }
    if ($null -ne $Deposit) { $body.initialDeposit = $Deposit }
    $user = (Call POST '/api/admin/users' $body $admin).Json
    $token = (Call POST '/api/auth/login' @{ email = $email; password = $pw }).Json.token
    [pscustomobject]@{ User = $user; Token = $token; Account = $(if ($user.accounts) { $user.accounts[0] }) }
}

# --- setup: bank X (2 customers) and bank Y (1 customer), one staff each ---
$bankX = (Call POST '/api/admin/banks' @{ name = "Smoke Bank X $suffix"; code = "X$suffix" } $admin).Json
$bankY = (Call POST '/api/admin/banks' @{ name = "Smoke Bank Y $suffix"; code = "Y$suffix" } $admin).Json
$staffX = New-TestUser 'Staff X' 'Bank' $bankX.id
$staffY = New-TestUser 'Staff Y' 'Bank' $bankY.id
$cx1 = New-TestUser 'Cust Xone' 'User' $bankX.id 1000
$cx2 = New-TestUser 'Cust Xtwo' 'User' $bankX.id
$cy1 = New-TestUser 'Cust Yone' 'User' $bankY.id 500
Assert 'Setup: banks, staff and customers created' ([bool]$staffX.Token -and [bool]$staffY.Token -and [bool]$cx1.Token -and [bool]$cy1.Token)

function Send-Transfer($From, $To, [decimal]$Amount) {
    (Call POST '/api/customer/transfers' @{ fromAccountId = $From.Account.id; toAccountNumber = $To.Account.accountNumber; amount = $Amount } $From.Token).Json
}
$tInternal = Send-Transfer $cx1 $cx2 100   # X -> X
$tOut      = Send-Transfer $cx1 $cy1 200   # X -> Y
$tIn       = Send-Transfer $cy1 $cx2 50    # Y -> X
Assert 'Setup: 3 transfers completed' ([bool]$tInternal.reference -and [bool]$tOut.reference -and [bool]$tIn.reference)
# Expected for X today: in = 1000 + 100 + 50 = 1150 (3), out = 100 + 200 = 300 (2). Y: in = 500 + 200 = 700 (2), out = 50 (1).

# --- role enforcement ---
Check 'Bank endpoint without token -> 401' (Call GET '/api/bank/summary') 401
Check 'Customer -> bank endpoint 403' (Call GET '/api/bank/transactions' -Token $cx1.Token) 403
Check 'Admin -> bank endpoint 403' (Call GET '/api/bank/summary' -Token $admin) 403
Check 'Bank staff -> customer endpoint 403' (Call GET '/api/customer/accounts' -Token $staffX.Token) 403

# --- summary ---
Check 'X summary' (Call GET '/api/bank/summary' -Token $staffX.Token) 200 { param($j) $j.bankCode -eq "X$suffix" -and $j.accounts -eq 2 -and $j.customers -eq 2 -and $j.totalBalance -eq 850 -and $j.cashInToday -eq 1150 -and $j.cashOutToday -eq 300 -and $j.transactionsToday -eq 4 }
Check 'Y summary' (Call GET '/api/bank/summary' -Token $staffY.Token) 200 { param($j) $j.accounts -eq 1 -and $j.totalBalance -eq 650 }

# --- transaction logs ---
$r = Call GET '/api/bank/transactions' -Token $staffX.Token
Check 'X logs: 4 transactions' $r 200 { param($j) $j.total -eq 4 }
$items = @($r.Json.items)
Assert 'X logs: directions In=2 Out=1 Internal=1' ((@($items | Where-Object direction -eq 'In').Count -eq 2) -and (@($items | Where-Object direction -eq 'Out').Count -eq 1) -and (@($items | Where-Object direction -eq 'Internal').Count -eq 1))
$outRow = $items | Where-Object reference -eq $tOut.reference
$last4 = $cy1.Account.accountNumber.Substring(8)
Assert 'X logs: other-bank account masked' ($outRow.toAccount -eq ('********' + $last4) -and $outRow.fromAccount -eq $cx1.Account.accountNumber) "to=$($outRow.toAccount)"
Check 'X logs: filter type=Deposit' (Call GET '/api/bank/transactions?type=Deposit' -Token $staffX.Token) 200 { param($j) $j.total -eq 1 }
Check 'X logs: filter by Y account number' (Call GET "/api/bank/transactions?accountNumber=$($cy1.Account.accountNumber)" -Token $staffX.Token) 200 { param($j) $j.total -eq 2 }
Check 'X logs: filter by reference' (Call GET "/api/bank/transactions?reference=$($tInternal.reference)" -Token $staffX.Token) 200 { param($j) $j.total -eq 1 }
Check 'X logs: bad account number -> 400' (Call GET '/api/bank/transactions?accountNumber=abc' -Token $staffX.Token) 400

# --- isolation between banks ---
Check 'Y logs: 3 transactions' (Call GET '/api/bank/transactions' -Token $staffY.Token) 200 { param($j) $j.total -eq 3 }
Check 'Y cannot see X internal transfer' (Call GET "/api/bank/transactions?reference=$($tInternal.reference)" -Token $staffY.Token) 200 { param($j) $j.total -eq 0 }
Check 'bankId in query is ignored' (Call GET "/api/bank/transactions?bankId=$($bankY.id)" -Token $staffX.Token) 200 { param($j) $j.total -eq 4 }

# --- cash reports ---
$today = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd')
$r = Call GET '/api/bank/reports/cash' -Token $staffX.Token
Check 'X daily report: totals' $r 200 { param($j) $j.period -eq 'Daily' -and $j.totalCashIn -eq 1150 -and $j.inCount -eq 3 -and $j.totalCashOut -eq 300 -and $j.outCount -eq 2 -and $j.net -eq 850 }
Assert 'X daily report: 30 rows, today last' (@($r.Json.rows).Count -eq 30 -and $r.Json.rows[-1].label -eq $today -and $r.Json.rows[-1].cashIn -eq 1150) "rows=$(@($r.Json.rows).Count) last=$($r.Json.rows[-1].label)"
Check 'X weekly report: 12 weeks, same totals' (Call GET '/api/bank/reports/cash?period=Weekly' -Token $staffX.Token) 200 { param($j) @($j.rows).Count -eq 12 -and $j.totalCashIn -eq 1150 -and $j.totalCashOut -eq 300 -and $j.rows[-1].label -match '^\d{4}-W\d{2}$' }
Check 'X monthly report: 12 months, same totals' (Call GET '/api/bank/reports/cash?period=Monthly' -Token $staffX.Token) 200 { param($j) @($j.rows).Count -eq 12 -and $j.totalCashIn -eq 1150 -and $j.rows[-1].label -eq $today.Substring(0, 7) }
Check 'Y daily report: own totals only' (Call GET '/api/bank/reports/cash' -Token $staffY.Token) 200 { param($j) $j.totalCashIn -eq 700 -and $j.totalCashOut -eq 50 }
Check 'Report custom range (today only)' (Call GET "/api/bank/reports/cash?from=$today&to=$today" -Token $staffX.Token) 200 { param($j) @($j.rows).Count -eq 1 -and $j.totalCashIn -eq 1150 }
Check 'Report invalid period -> 400' (Call GET '/api/bank/reports/cash?period=Yearly' -Token $staffX.Token) 400
Check 'Report from after to -> 400' (Call GET '/api/bank/reports/cash?from=2026-12-31&to=2026-01-01' -Token $staffX.Token) 400
Check 'Daily report over 1 year -> 400' (Call GET '/api/bank/reports/cash?from=2024-01-01&to=2026-01-01' -Token $staffX.Token) 400

Write-Results
