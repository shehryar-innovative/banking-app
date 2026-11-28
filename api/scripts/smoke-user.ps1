<#
  Smoke test for customer (User role) features: accounts, statement, beneficiaries, transfers, data isolation, concurrency.
  Prompts for the admin email/password (used only to create two test customers in a new test bank).
  Usage:  powershell -ExecutionPolicy Bypass -File api\scripts\smoke-user.ps1 [-BaseUrl http://localhost:5276]
  Compatible with Windows PowerShell 5.1 (.NET Framework); do not use .NET Core-only APIs here.
#>
param([string]$BaseUrl = 'http://localhost:5276')
. (Join-Path $PSScriptRoot '_smoke-common.ps1')

$admin = (Connect-Admin).token

# --- setup: test bank + customer A (1000.00) + customer B (0) ---
$code = 'U' + (Get-Random -Minimum 10000 -Maximum 99999)
$bankId = (Call POST '/api/admin/banks' @{ name = "Smoke User Bank $code"; code = $code } $admin).Json.id
$pwA = NewPassword; $pwB = NewPassword
$emailA = "alice.$code@test.local".ToLower(); $emailB = "bob.$code@test.local".ToLower()
$userA = (Call POST '/api/admin/users' @{ fullName = 'Alice Tester'; email = $emailA; password = $pwA; role = 'User'; bankId = $bankId; initialDeposit = 1000 } $admin).Json
$userB = (Call POST '/api/admin/users' @{ fullName = 'Bob Tester'; email = $emailB; password = $pwB; role = 'User'; bankId = $bankId } $admin).Json
$a = (Call POST '/api/auth/login' @{ email = $emailA; password = $pwA }).Json.token
$b = (Call POST '/api/auth/login' @{ email = $emailB; password = $pwB }).Json.token
Assert 'Setup: two customers logged in' ([bool]$a -and [bool]$b)
$accA = $userA.accounts[0]; $accB = $userB.accounts[0]

# --- accounts & role enforcement ---
Check 'A: list my accounts' (Call GET '/api/customer/accounts' -Token $a) 200 { param($j) @($j).Count -eq 1 -and $j[0].balance -eq 1000 -and $j[0].accountNumber -eq $accA.accountNumber }
Check 'Customer endpoint without token -> 401' (Call GET '/api/customer/accounts') 401
Check 'Admin -> customer endpoint 403' (Call GET '/api/customer/accounts' -Token $admin) 403
Check 'A: opening deposit on statement' (Call GET "/api/customer/accounts/$($accA.id)/statement" -Token $a) 200 { param($j) $j.lines.total -eq 1 -and $j.lines.items[0].direction -eq 'Credit' -and $j.totalCredits -eq 1000 }

# --- beneficiaries ---
$r = Call POST '/api/customer/beneficiaries' @{ nickname = 'Bob'; accountNumber = $accB.accountNumber } $a
Check 'A: add B as beneficiary (masked name)' $r 201 { param($j) $j.accountHolder -eq 'Bob T.' }
$benId = $r.Json.id
Check 'Duplicate beneficiary -> 409' (Call POST '/api/customer/beneficiaries' @{ nickname = 'Bob2'; accountNumber = $accB.accountNumber } $a) 409
Check 'Beneficiary bad format -> 400' (Call POST '/api/customer/beneficiaries' @{ nickname = 'X'; accountNumber = '12ab' } $a) 400
Check 'Beneficiary unknown account -> 404' (Call POST '/api/customer/beneficiaries' @{ nickname = 'X'; accountNumber = '000000000000' } $a) 404
Check 'Own account as beneficiary -> 400' (Call POST '/api/customer/beneficiaries' @{ nickname = 'Me'; accountNumber = $accA.accountNumber } $a) 400
Check 'A: list beneficiaries' (Call GET '/api/customer/beneficiaries' -Token $a) 200 { param($j) @($j).Count -eq 1 }
$benB = (Call POST '/api/customer/beneficiaries' @{ nickname = 'Alice'; accountNumber = $accA.accountNumber } $b).Json.id
Check 'A cannot delete B''s beneficiary -> 404' (Call DELETE "/api/customer/beneficiaries/$benB" -Token $a) 404

# --- transfers ---
$r = Call POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = $accB.accountNumber; amount = 250.25; description = 'Smoke test' } $a
Check 'A -> B transfer 250.25' $r 201 { param($j) $j.balanceAfter -eq 749.75 -and $j.reference -like 'TXN*' -and $j.toAccountHolder -eq 'Bob T.' }
Check 'B balance is 250.25' (Call GET '/api/customer/accounts' -Token $b) 200 { param($j) $j[0].balance -eq 250.25 }
Check 'A statement: debit with counterparty' (Call GET "/api/customer/accounts/$($accA.id)/statement" -Token $a) 200 { param($j) $j.lines.total -eq 2 -and $j.lines.items[0].direction -eq 'Debit' -and $j.lines.items[0].balanceAfter -eq 749.75 -and $j.lines.items[0].counterpartyAccount -eq $accB.accountNumber }
Check 'B statement: credit 250.25' (Call GET "/api/customer/accounts/$($accB.id)/statement" -Token $b) 200 { param($j) $j.lines.items[0].direction -eq 'Credit' -and $j.lines.items[0].amount -eq 250.25 }

Check 'Insufficient balance -> 422' (Call POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = $accB.accountNumber; amount = 100000 } $a) 422
Check 'Amount 0 -> 400' (Call POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = $accB.accountNumber; amount = 0 } $a) 400
Check 'Negative amount -> 400' (Call POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = $accB.accountNumber; amount = -5 } $a) 400
Check '3 decimals -> 400' (Call POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = $accB.accountNumber; amount = 1.005 } $a) 400
Check 'Same account -> 400' (Call POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = $accA.accountNumber; amount = 1 } $a) 400
Check 'Unknown recipient -> 404' (Call POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = '000000000000'; amount = 1 } $a) 404

# --- data isolation ---
Check 'A debits B''s account -> 404' (Call POST '/api/customer/transfers' @{ fromAccountId = $accB.id; toAccountNumber = $accA.accountNumber; amount = 1 } $a) 404
Check 'A reads B''s statement -> 404' (Call GET "/api/customer/accounts/$($accB.id)/statement" -Token $a) 404
Check 'B balance unchanged after attempts' (Call GET '/api/customer/accounts' -Token $b) 200 { param($j) $j[0].balance -eq 250.25 }

# --- inactive recipient ---
Call PUT "/api/admin/users/$($userB.id)" @{ fullName = 'Bob Tester'; isActive = $false } $admin | Out-Null
Check 'Transfer to deactivated customer -> 422' (Call POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = $accB.accountNumber; amount = 1 } $a) 422
Call PUT "/api/admin/users/$($userB.id)" @{ fullName = 'Bob Tester'; isActive = $true } $admin | Out-Null

# --- concurrency: 5 simultaneous transfers of 200 from 749.75 -> exactly 3 succeed ---
$par = Invoke-Parallel 5 POST '/api/customer/transfers' @{ fromAccountId = $accA.id; toAccountNumber = $accB.accountNumber; amount = 200 } $a
$ok = @($par | Where-Object Status -eq 201).Count; $rejected = @($par | Where-Object Status -eq 422).Count
Assert 'Concurrent: 3 succeed, 2 rejected' ($ok -eq 3 -and $rejected -eq 2) "succeeded=$ok rejected=$rejected statuses=$(($par | ForEach-Object Status) -join ',')"
$balA = (Call GET '/api/customer/accounts' -Token $a).Json[0].balance
$balB = (Call GET '/api/customer/accounts' -Token $b).Json[0].balance
Assert 'Concurrent: A ends at 149.75' ($balA -eq 149.75) "A=$balA"
Assert 'Money conserved: A + B = 1000' (($balA + $balB) -eq 1000) "A=$balA B=$balB"
$stmt = (Call GET "/api/customer/accounts/$($accA.id)/statement?pageSize=1" -Token $a).Json
Assert 'Ledger matches balance' ($stmt.lines.items[0].balanceAfter -eq $balA) "ledger=$($stmt.lines.items[0].balanceAfter) balance=$balA"

# --- cleanup + audit ---
Check 'A: delete beneficiary' (Call DELETE "/api/customer/beneficiaries/$benId" -Token $a) 204
Check 'Audit: TransferCompleted logged' (Call GET '/api/admin/audit-logs?action=TransferCompleted&pageSize=5' -Token $admin) 200 { param($j) $j.total -ge 4 }

Write-Results
